
const express = require("express");
const mongoose = require("mongoose");
const Item = require("../models/Item");
const upload = require("../middleware/upload");

const router = express.Router();

// CREATE A NEW LOST OR FOUND ITEM WITH PHOTO UPLOAD
router.post("/", upload.single("image"), async (req, res) => {
  try {
    const {
      title,
      type,
      category,
      description,
      location,
      date,
      imageUrl,
      postedBy,
    } = req.body;

    if (
      !title ||
      !type ||
      !category ||
      !description ||
      !location ||
      !date ||
      !postedBy
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required item details.",
      });
    }

    if (!["lost", "found"].includes(type)) {
      return res.status(400).json({
        success: false,
        message: "Type must be lost or found.",
      });
    }

    if (!mongoose.isValidObjectId(postedBy)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID reference.",
      });
    }

    const newItem = await Item.create({
      title,
      type,
      category,
      description,
      location,
      date,
      imageUrl: req.file
        ? `/uploads/${req.file.filename}`
        : imageUrl || "",
      postedBy,
    });

    return res.status(201).json({
      success: true,
      message: "Item posted successfully!",
      item: newItem,
    });
  } catch (error) {
    console.error("Create item error:", error.message);

    // Delete uploaded file if item creation fails
    if (req.file) {
      const fs = require("fs");
      const path = require("path");

      const filePath = path.join(
        __dirname,
        "..",
        "uploads",
        req.file.filename
      );

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }
    }

    return res.status(500).json({
      success: false,
      message: "Unable to post item.",
    });
  }
});

// SUBMIT A CLAIM REQUEST
router.post("/:id/claims", async (req, res) => {
  try {
    const { requestedBy } = req.body;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid item ID.",
      });
    }

    if (!mongoose.isValidObjectId(requestedBy)) {
      return res.status(400).json({
        success: false,
        message: "Valid student ID is required.",
      });
    }

    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Item not found.",
      });
    }

    if (item.type !== "found") {
      return res.status(400).json({
        success: false,
        message: "Only found items can receive claim requests.",
      });
    }

    if (item.postedBy.toString() === requestedBy) {
      return res.status(400).json({
        success: false,
        message: "You cannot claim your own item.",
      });
    }

    if (item.status !== "ACTIVE" && item.status !== "CLAIM_PENDING") {
      return res.status(400).json({
        success: false,
        message: "This item is no longer available for claims.",
      });
    }

    const existingClaim = item.claims.find(
      (claim) =>
        claim.requestedBy.toString() === requestedBy &&
        claim.status === "PENDING"
    );

    if (existingClaim) {
      return res.status(400).json({
        success: false,
        message: "You already have a pending claim for this item.",
      });
    }

    item.claims.push({
      requestedBy,
      status: "PENDING",
    });

    item.status = "CLAIM_PENDING";

    await item.save();

    return res.status(201).json({
      success: true,
      message: "Claim request submitted successfully!",
      item,
    });
  } catch (error) {
    console.error("Submit claim error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to submit claim request.",
    });
  }
});

// VIEW CLAIM REQUESTS - ORIGINAL REPORTER
router.get("/:id/claims", async (req, res) => {
  try {
    const { reporterId } = req.query;

    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid item ID.",
      });
    }

    if (!mongoose.isValidObjectId(reporterId)) {
      return res.status(400).json({
        success: false,
        message: "Valid reporter ID is required.",
      });
    }

    const item = await Item.findById(req.params.id)
      .populate("claims.requestedBy", "name studentId");

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Item not found.",
      });
    }

    if (item.postedBy.toString() !== reporterId) {
      return res.status(403).json({
        success: false,
        message: "Only the original reporter can view these claims.",
      });
    }

    return res.status(200).json({
      success: true,
      claims: item.claims,
    });
  } catch (error) {
    console.error("Get claims error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve claim requests.",
    });
  }
});

// ACCEPT OR REJECT A CLAIM REQUEST
router.patch("/:id/claims/:claimId", async (req, res) => {
  try {
    const { reporterId, decision } = req.body;

    if (
      !mongoose.isValidObjectId(req.params.id) ||
      !mongoose.isValidObjectId(req.params.claimId) ||
      !mongoose.isValidObjectId(reporterId)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid item, claim, or reporter ID.",
      });
    }

    if (!["ACCEPTED", "REJECTED"].includes(decision)) {
      return res.status(400).json({
        success: false,
        message: "Decision must be ACCEPTED or REJECTED.",
      });
    }

    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Item not found.",
      });
    }

    if (item.postedBy.toString() !== reporterId) {
      return res.status(403).json({
        success: false,
        message: "Only the original reporter can decide claims.",
      });
    }

    const claim = item.claims.id(req.params.claimId);

    if (!claim) {
      return res.status(404).json({
        success: false,
        message: "Claim request not found.",
      });
    }

    if (claim.status !== "PENDING") {
      return res.status(400).json({
        success: false,
        message: "This claim request has already been decided.",
      });
    }

    if (decision === "ACCEPTED") {
      if (item.status !== "CLAIM_PENDING") {
        return res.status(400).json({
          success: false,
          message: "This item is no longer available.",
        });
      }

      const anotherAcceptedClaim = item.claims.some(
        (otherClaim) =>
          otherClaim._id.toString() !== claim._id.toString() &&
          otherClaim.status === "ACCEPTED"
      );

      if (anotherAcceptedClaim) {
        return res.status(400).json({
          success: false,
          message: "Another claim has already been accepted.",
        });
      }

      claim.status = "ACCEPTED";
      item.status = "CLAIM_ACCEPTED";

      // Other pending claims are automatically rejected.
      item.claims.forEach((otherClaim) => {
        if (
          otherClaim._id.toString() !== claim._id.toString() &&
          otherClaim.status === "PENDING"
        ) {
          otherClaim.status = "REJECTED";
        }
      });
    } else {
      claim.status = "REJECTED";

      const pendingClaims = item.claims.some(
        (otherClaim) => otherClaim.status === "PENDING"
      );

      const acceptedClaims = item.claims.some(
        (otherClaim) => otherClaim.status === "ACCEPTED"
      );

      if (!pendingClaims && !acceptedClaims) {
        item.status = "ACTIVE";
      }
    }

    await item.save();

    return res.status(200).json({
      success: true,
      message: `Claim request ${decision.toLowerCase()} successfully.`,
      item,
    });
  } catch (error) {
    console.error("Claim decision error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to process claim request.",
    });
  }
});

// GET ALL ITEMS FOR HOMEPAGE
router.get("/", async (req, res) => {
  try {
    const { type, category, search } = req.query;

    const filter = {};

    if (type && ["lost", "found"].includes(type)) {
      filter.type = type;
    }

    if (category) {
      filter.category = category;
    }

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { location: { $regex: search, $options: "i" } },
      ];
    }

    const items = await Item.find(filter)
      .populate("postedBy", "name studentId")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: items.length,
      items,
    });
  } catch (error) {
    console.error("Get items error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve items.",
    });
  }
});

// GET ONE ITEM BY ID
router.get("/:id", async (req, res) => {
  try {
    const item = await Item.findById(req.params.id)
      .populate("postedBy", "name studentId");

    if (!item) {
      return res.status(404).json({
        success: false,
        message: "Item not found.",
      });
    }

    return res.status(200).json({
      success: true,
      item,
    });
  } catch (error) {
    return res.status(400).json({
      success: false,
      message: "Invalid item ID.",
    });
  }
});

module.exports = router;
