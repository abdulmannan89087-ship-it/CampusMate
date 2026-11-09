
import { useState, useEffect } from "react";
import "./App.css";

const API_URL = "http://localhost:5000/api";

function getToday() {
  const today = new Date();
  const offset = today.getTimezoneOffset();
  return new Date(today.getTime() - offset * 60000)
    .toISOString()
    .split("T")[0];
}

function getItemIcon(category) {
  if (category === "Electronics") return "🎧";
  if (category === "Personal Items") return "👛";
  if (category === "Books") return "📚";
  return "🎒";
}

function getImageUrl(imageUrl) {
  if (!imageUrl) return "";

  if (
    imageUrl.startsWith("http://") ||
    imageUrl.startsWith("https://")
  ) {
    return imageUrl;
  }

  return `http://localhost:5000${imageUrl.startsWith("/") ? "" : "/"}${imageUrl}`;
}

function formatDate(dateValue) {
  if (!dateValue) return "Date not available";

  const date = new Date(dateValue);

  if (Number.isNaN(date.getTime())) return dateValue;

  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function App() {
  const [items, setItems] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [itemsError, setItemsError] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [modal, setModal] = useState("");
  const [selectedItem, setSelectedItem] = useState(null);

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("campusmateUser")) || null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState("login");
  const [authForm, setAuthForm] = useState({
    studentId: "",
    name: "",
    collegeEmail: "",
    password: "",
  });

  const [authMessage, setAuthMessage] = useState("");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: "Electronics",
    location: "",
    description: "",
    type: "LOST",
    date: getToday(),
  });

  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState("");
  const [selectedImage, setSelectedImage] = useState(null);
  const [imagePreview, setImagePreview] = useState("");

  // Claim request states
  const [claims, setClaims] = useState([]);
  const [claimsLoading, setClaimsLoading] = useState(false);
  const [claimsError, setClaimsError] = useState("");
  const [claimMessage, setClaimMessage] = useState("");
  const [claimActionLoading, setClaimActionLoading] = useState(false);

  // Load items from MongoDB
  async function loadItems() {
    setItemsLoading(true);
    setItemsError("");

    try {
      const response = await fetch(`${API_URL}/items`);
      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to load items.");
      }

      const databaseItems = (data.items || []).map((item) => ({
        ...item,
        id: item._id,
        type: item.type.toUpperCase(),
        date: formatDate(item.date),
        icon: getItemIcon(item.category),
      }));

      setItems(databaseItems);
    } catch (error) {
      setItemsError(error.message || "Unable to connect to the server.");
    } finally {
      setItemsLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

  const filteredItems = items.filter((item) => {
    const matchesFilter = filter === "ALL" || item.type === filter;

    const searchText =
      `${item.title} ${item.category} ${item.location}`.toLowerCase();

    return matchesFilter && searchText.includes(search.toLowerCase());
  });

  // Open report form
  function openReport(type) {
    if (!user) {
      openAuth("login");
      setAuthError("Please log in before reporting an item.");
      return;
    }

    setForm({
      title: "",
      category: "Electronics",
      location: "",
      description: "",
      type,
      date: getToday(),
    });

    setReportError("");
    setSelectedImage(null);
    setImagePreview("");
    setModal("report");
  }

  // Open login or registration
  function openAuth(mode) {
    setAuthMode(mode);
    setAuthError("");
    setAuthMessage("");

    setAuthForm({
      studentId: "",
      name: "",
      collegeEmail: "",
      password: "",
    });

    setModal("login");
  }

  // Login and registration
  async function handleAuthSubmit(event) {
    event.preventDefault();

    setAuthError("");
    setAuthMessage("");
    setAuthLoading(true);

    try {
      const endpoint =
        authMode === "register"
          ? `${API_URL}/auth/register`
          : `${API_URL}/auth/login`;

      const requestBody =
        authMode === "register"
          ? authForm
          : {
              studentId: authForm.studentId,
              password: authForm.password,
            };

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestBody),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Something went wrong.");
      }

      if (authMode === "register") {
        setAuthMessage(
          "Registration successful! You can now log in with your Student ID."
        );

        setAuthMode("login");

        setAuthForm({
          studentId: authForm.studentId,
          name: "",
          collegeEmail: "",
          password: "",
        });
      } else {
        if (!data.user) {
          throw new Error(
            "Login succeeded, but student details were not returned."
          );
        }

        setUser(data.user);

        localStorage.setItem(
          "campusmateUser",
          JSON.stringify(data.user)
        );

        setModal("");
        setAuthMessage("");

        alert(`Welcome to CampusMate, ${data.user.name}!`);
      }
    } catch (error) {
      setAuthError(error.message || "Unable to connect to the server.");
    } finally {
      setAuthLoading(false);
    }
  }

  // Logout
  function handleLogout() {
    setUser(null);
    localStorage.removeItem("campusmateUser");
    alert("You have logged out successfully.");
  }

  // Submit lost or found report with an optional photo
  async function handleSubmit(event) {
    event.preventDefault();

    if (!user || !user.id) {
      setReportError("Please log in again before submitting a report.");
      return;
    }

    if (selectedImage) {
      const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp",
      ];

      if (!allowedTypes.includes(selectedImage.type)) {
        setReportError("Please select a JPG, PNG or WEBP image.");
        return;
      }

      if (selectedImage.size > 5 * 1024 * 1024) {
        setReportError("Image size must be 5 MB or less.");
        return;
      }
    }

    setReportLoading(true);
    setReportError("");

    try {
      const requestBody = new FormData();

      requestBody.append("title", form.title);
      requestBody.append("type", form.type.toLowerCase());
      requestBody.append("category", form.category);
      requestBody.append("description", form.description);
      requestBody.append("location", form.location);
      requestBody.append("date", form.date);
      requestBody.append("postedBy", user.id);

      if (selectedImage) {
        requestBody.append("image", selectedImage);
      }

      const response = await fetch(`${API_URL}/items`, {
        method: "POST",
        body: requestBody,
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Unable to submit your report.");
      }

      setModal("");
      setSelectedImage(null);
      setImagePreview("");
      setFilter("ALL");
      setSearch("");

      await loadItems();

      alert("Your item has been reported successfully!");
    } catch (error) {
      setReportError(
        error.message || "Unable to connect to the server."
      );
    } finally {
      setReportLoading(false);
    }
  }

  // Check whether the logged-in student reported this item
  function isItemOwner(item) {
    const owner = item?.postedBy;

    const ownerId =
      owner && typeof owner === "object"
        ? owner._id || owner.id
        : owner;

    return Boolean(
      user?.id &&
      ownerId &&
      String(ownerId) === String(user.id)
    );
  }

  // Submit a claim request
  async function handleClaimRequest() {
    if (!user) {
      openAuth("login");
      setAuthError("Please log in before requesting an item.");
      return;
    }

    if (!selectedItem || selectedItem.type !== "FOUND") {
      setClaimsError("Only found items can receive claim requests.");
      return;
    }

    setClaimActionLoading(true);
    setClaimsError("");
    setClaimMessage("");

    try {
      const response = await fetch(
        `${API_URL}/items/${selectedItem.id}/claims`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            requestedBy: user.id,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to submit your claim request."
        );
      }

      setClaimMessage(
        data.message || "Your claim request was sent successfully."
      );

      await loadItems();
    } catch (error) {
      setClaimsError(
        error.message || "Unable to submit your claim request."
      );
    } finally {
      setClaimActionLoading(false);
    }
  }

  // Original reporter views claim requests
  async function handleViewClaims() {
    if (!user || !selectedItem) return;

    setModal("claims");
    setClaims([]);
    setClaimsError("");
    setClaimsLoading(true);

    try {
      const response = await fetch(
        `${API_URL}/items/${selectedItem.id}/claims?reporterId=${encodeURIComponent(
          user.id
        )}`
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || "Unable to load claim requests."
        );
      }

      const receivedClaims =
        data.claims ||
        data.item?.claims ||
        data.data?.claims ||
        [];

      setClaims(receivedClaims);
    } catch (error) {
      setClaimsError(
        error.message || "Unable to load claim requests."
      );
    } finally {
      setClaimsLoading(false);
    }
  }

  // Accept or reject a claim
  async function handleClaimDecision(claimId, status) {
    if (!user || !selectedItem) return;

    setClaimActionLoading(true);
    setClaimsError("");

    try {
      const response = await fetch(
        `${API_URL}/items/${selectedItem.id}/claims/${claimId}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            reporterId: user.id,
            decision: status,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(
          data.message || `Unable to ${status.toLowerCase()} this request.`
        );
      }

      await handleViewClaims();
      await loadItems();
    } catch (error) {
      setClaimsError(
        error.message || "Unable to update the claim request."
      );
    } finally {
      setClaimActionLoading(false);
    }
  }

  // Close modal
  function closeModal() {
    setModal("");
    setSelectedItem(null);
    setAuthError("");
    setAuthMessage("");
    setReportError("");
    setClaimsError("");
    setClaimMessage("");
    setClaims([]);
    setSelectedImage(null);
    setImagePreview("");
  }

  return (
    <div className="app">
      <nav className="navbar">
        <a href="#home" className="brand">
          <span className="brand-icon">C</span>
          <span>CampusMate</span>
        </a>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#items">Lost & Found</a>
          <a href="#how">How it works</a>
        </div>

        {user ? (
          <div className="nav-links">
            <span>Welcome, {user.name}</span>
            <button className="login-btn" onClick={handleLogout}>
              Logout
            </button>
          </div>
        ) : (
          <button
            className="login-btn"
            onClick={() => openAuth("login")}
          >
            Login / Register
          </button>
        )}
      </nav>

      <main>
        <section className="hero" id="home">
          <div className="hero-content">
            <span className="eyebrow">YOUR CAMPUS, CONNECTED</span>

            <h1>
              Lost something?
              <br />
              <span>Let's find it together.</span>
            </h1>

            <p>
              A smarter way to report lost belongings and return found items.
              Connect with your campus community and make every lost item a
              found story.
            </p>

            <div className="hero-buttons">
              <button
                className="primary-btn"
                onClick={() => openReport("LOST")}
              >
                + Report Lost Item
              </button>

              <button
                className="secondary-btn"
                onClick={() => openReport("FOUND")}
              >
                + Report Found Item
              </button>
            </div>

            <div className="hero-note">
              ✓ Simple reporting &nbsp; ✓ Student community
            </div>
          </div>

          <div className="hero-art">
            <div className="art-circle"></div>

            <div className="art-card">
              <span className="art-search">⌕</span>
              <span className="art-box">📦</span>
              <h3>Lost & Found</h3>
              <p>Helping things find their way home.</p>
              <div className="art-tag">Campus community</div>
            </div>

            <div className="floating-icon icon-one">🔑</div>
            <div className="floating-icon icon-two">🎒</div>
            <div className="floating-icon icon-three">✓</div>
          </div>
        </section>

        <section className="stats">
          <div>
            <strong>01</strong>
            <span>Report an item</span>
          </div>

          <div>
            <strong>02</strong>
            <span>Find a match</span>
          </div>

          <div>
            <strong>03</strong>
            <span>Return it safely</span>
          </div>
        </section>

        <section className="items-section" id="items">
          <div className="section-heading">
            <div>
              <span className="eyebrow">CAMPUS COMMUNITY</span>
              <h2>Recently reported items</h2>
              <p>Explore the latest lost and found reports.</p>
            </div>

            <button
              className="view-all"
              onClick={() => {
                setFilter("ALL");
                setSearch("");
              }}
            >
              View all →
            </button>
          </div>

          <div className="search-row">
            <input
              type="text"
              placeholder="Search for an item, e.g. wallet, phone..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />

            <select
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            >
              <option value="ALL">All items</option>
              <option value="LOST">Lost items</option>
              <option value="FOUND">Found items</option>
            </select>
          </div>

          <div className="item-grid">
            {itemsLoading ? (
              <div className="empty-state">
                <h3>Loading items...</h3>
                <p>Please wait while we get reports from the database.</p>
              </div>
            ) : itemsError ? (
              <div className="empty-state">
                <h3>Unable to load items</h3>
                <p>{itemsError}</p>
                <button className="view-all" onClick={loadItems}>
                  Try again
                </button>
              </div>
            ) : filteredItems.length > 0 ? (
              filteredItems.map((item) => (
                <article className="item-card" key={item.id}>
                  <div className={`item-image ${item.type.toLowerCase()}`}>
                    {item.imageUrl ? (
                      <img
                        src={getImageUrl(item.imageUrl)}
                        alt={item.title}
                        className="uploaded-item-image"
                      />
                    ) : (
                      <span className="item-emoji">{item.icon}</span>
                    )}

                    <span className={`status ${item.type.toLowerCase()}`}>
                      {item.type}
                    </span>
                  </div>

                  <div className="item-info">
                    <span className="category">{item.category}</span>
                    <h3>{item.title}</h3>
                    <p>📍 {item.location}</p>

                    <div className="item-footer">
                      <span>🗓 {item.date}</span>

                      <button
                        onClick={() => {
                          setSelectedItem(item);
                          setClaimMessage("");
                          setClaimsError("");
                          setModal("details");
                        }}
                      >
                        View details →
                      </button>
                    </div>
                  </div>
                </article>
              ))
            ) : (
              <div className="empty-state">
                <span>🔎</span>
                <h3>No items found</h3>
                <p>
                  {items.length === 0
                    ? "No reports have been submitted yet. Be the first to report an item!"
                    : "Try another search or select a different filter."}
                </p>
              </div>
            )}
          </div>

          <p className="demo-note">
            Reports are saved in the CampusMate database.
          </p>
        </section>

        <section className="how-section" id="how">
          <span className="eyebrow">QUICK & EASY</span>
          <h2>How CampusMate works</h2>

          <div className="how-grid">
            <div className="how-card">
              <span>📝</span>
              <h3>Report</h3>
              <p>Post details of your lost or found item.</p>
            </div>

            <div className="how-card">
              <span>🔎</span>
              <h3>Discover</h3>
              <p>Browse reports and find items that match yours.</p>
            </div>

            <div className="how-card">
              <span>🤝</span>
              <h3>Reconnect</h3>
              <p>Verify ownership and arrange a safe handover.</p>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="brand">
          <span className="brand-icon">C</span>
          <span>CampusMate</span>
        </div>

        <p>Making campus life a little easier.</p>
        <span>© 2026 CampusMate</span>
      </footer>

      {modal && (
        <div className="modal-overlay" onClick={closeModal}>
          <div
            className="modal-box"
            onClick={(event) => event.stopPropagation()}
          >
            <button className="modal-close" onClick={closeModal}>
              ×
            </button>

            {/* REPORT FORM */}
            {modal === "report" && (
              <>
                <span className="eyebrow">CAMPUS COMMUNITY</span>

                <h2>
                  Report {form.type === "LOST" ? "a Lost" : "a Found"} Item
                </h2>

                <p className="modal-description">
                  Enter the details below to create your report.
                </p>

                {reportError && (
                  <p style={{ color: "red", marginBottom: "12px" }}>
                    {reportError}
                  </p>
                )}

                <form onSubmit={handleSubmit} className="report-form">
                  <label>Item name</label>

                  <input
                    required
                    placeholder="e.g. Black wallet"
                    value={form.title}
                    onChange={(event) =>
                      setForm({ ...form, title: event.target.value })
                    }
                  />

                  <label>Category</label>

                  <select
                    value={form.category}
                    onChange={(event) =>
                      setForm({ ...form, category: event.target.value })
                    }
                  >
                    <option>Electronics</option>
                    <option>Personal Items</option>
                    <option>Books</option>
                    <option>Accessories</option>
                    <option>Other</option>
                  </select>

                  <label>Location</label>

                  <input
                    required
                    placeholder="e.g. College library"
                    value={form.location}
                    onChange={(event) =>
                      setForm({ ...form, location: event.target.value })
                    }
                  />

                  <label>Date</label>

                  <input
                    required
                    type="date"
                    value={form.date}
                    onChange={(event) =>
                      setForm({ ...form, date: event.target.value })
                    }
                  />

                  <label>Description</label>

                  <textarea
                    required
                    placeholder="Describe the item..."
                    value={form.description}
                    onChange={(event) =>
                      setForm({ ...form, description: event.target.value })
                    }
                  />

                  <label>
                    Upload item photo (JPG, PNG or WEBP, max 5 MB)
                  </label>

                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => {
                      const file = event.target.files?.[0] || null;
                      setSelectedImage(file);

                      if (file) {
                        setImagePreview(URL.createObjectURL(file));
                      } else {
                        setImagePreview("");
                      }
                    }}
                  />

                  {imagePreview && (
                    <div style={{ marginTop: "12px" }}>
                      <img
                        src={imagePreview}
                        alt="Selected item preview"
                        style={{
                          width: "100%",
                          maxHeight: "220px",
                          objectFit: "contain",
                          borderRadius: "12px",
                        }}
                      />
                    </div>
                  )}

                  <button
                    className="primary-btn submit-btn"
                    type="submit"
                    disabled={reportLoading}
                  >
                    {reportLoading ? "Submitting..." : "Submit Report"}
                  </button>
                </form>
              </>
            )}

            {/* LOGIN AND REGISTRATION */}
            {modal === "login" && (
              <>
                <span className="eyebrow">WELCOME TO CAMPUSMATE</span>

                <h2>
                  {authMode === "login"
                    ? "Student Login"
                    : "Create Student Account"}
                </h2>

                <p className="modal-description">
                  {authMode === "login"
                    ? "Login using your registered Student ID and password."
                    : "Register using your student details."}
                </p>

                {authMessage && (
                  <p style={{ color: "green", marginBottom: "12px" }}>
                    {authMessage}
                  </p>
                )}

                {authError && (
                  <p style={{ color: "red", marginBottom: "12px" }}>
                    {authError}
                  </p>
                )}

                <form className="report-form" onSubmit={handleAuthSubmit}>
                  {authMode === "register" && (
                    <>
                      <label>Full name</label>

                      <input
                        required
                        placeholder="Enter your full name"
                        value={authForm.name}
                        onChange={(event) =>
                          setAuthForm({
                            ...authForm,
                            name: event.target.value,
                          })
                        }
                      />

                      <label>College email</label>

                      <input
                        required
                        type="email"
                        placeholder="Enter your college email"
                        value={authForm.collegeEmail}
                        onChange={(event) =>
                          setAuthForm({
                            ...authForm,
                            collegeEmail: event.target.value,
                          })
                        }
                      />
                    </>
                  )}

                  <label>Student ID</label>

                  <input
                    required
                    placeholder="Enter your Student ID"
                    value={authForm.studentId}
                    onChange={(event) =>
                      setAuthForm({
                        ...authForm,
                        studentId: event.target.value,
                      })
                    }
                  />

                  <label>Password</label>

                  <input
                    required
                    type="password"
                    placeholder="Enter your password"
                    value={authForm.password}
                    onChange={(event) =>
                      setAuthForm({
                        ...authForm,
                        password: event.target.value,
                      })
                    }
                  />

                  <button
                    className="primary-btn submit-btn"
                    type="submit"
                    disabled={authLoading}
                  >
                    {authLoading
                      ? "Please wait..."
                      : authMode === "login"
                        ? "Login"
                        : "Create Account"}
                  </button>
                </form>

                <p style={{ textAlign: "center", marginTop: "18px" }}>
                  {authMode === "login"
                    ? "Don't have an account?"
                    : "Already have an account?"}

                  <button
                    type="button"
                    className="view-all"
                    style={{ marginLeft: "6px" }}
                    onClick={() =>
                      openAuth(
                        authMode === "login" ? "register" : "login"
                      )
                    }
                  >
                    {authMode === "login" ? "Register" : "Login"}
                  </button>
                </p>
              </>
            )}

            {/* ITEM DETAILS */}
            {modal === "details" && selectedItem && (
              <>
                {selectedItem.imageUrl ? (
                  <img
                    src={getImageUrl(selectedItem.imageUrl)}
                    alt={selectedItem.title}
                    style={{
                      width: "100%",
                      maxHeight: "280px",
                      objectFit: "contain",
                      borderRadius: "14px",
                      marginBottom: "16px",
                    }}
                  />
                ) : (
                  <div className="details-icon">{selectedItem.icon}</div>
                )}

                <span className={`status ${selectedItem.type.toLowerCase()}`}>
                  {selectedItem.type}
                </span>

                <h2>{selectedItem.title}</h2>

                <p className="details-category">
                  {selectedItem.category}
                </p>

                <div className="details-information">
                  <p>
                    <strong>Location:</strong> {selectedItem.location}
                  </p>

                  <p>
                    <strong>Date:</strong> {selectedItem.date}
                  </p>

                  <p>
                    <strong>Description:</strong> {selectedItem.description}
                  </p>
                </div>

                {claimMessage && (
                  <p style={{ color: "green", marginTop: "14px" }}>
                    {claimMessage}
                  </p>
                )}

                {claimsError && (
                  <p style={{ color: "red", marginTop: "14px" }}>
                    {claimsError}
                  </p>
                )}

                {selectedItem.type === "FOUND" &&
                user &&
                isItemOwner(selectedItem) ? (
                  <button
                    className="primary-btn submit-btn"
                    onClick={handleViewClaims}
                  >
                    View claim requests
                  </button>
                ) : selectedItem.type === "FOUND" ? (
                  <button
                    className="primary-btn submit-btn"
                    onClick={handleClaimRequest}
                    disabled={claimActionLoading}
                  >
                    {claimActionLoading
                      ? "Sending request..."
                      : "Request to claim this item"}
                  </button>
                ) : (
                  <p
                    style={{
                      marginTop: "18px",
                      color: "#718096",
                      textAlign: "center",
                    }}
                  >
                    Claim requests are available for found items.
                  </p>
                )}
              </>
            )}

            {/* CLAIM REQUESTS */}
            {modal === "claims" && selectedItem && (
              <>
                <span className="eyebrow">CAMPUSMATE</span>

                <h2>Claim requests</h2>

                <p className="modal-description">
                  Requests for: {selectedItem.title}
                </p>

                {claimsLoading ? (
                  <p>Loading claim requests...</p>
                ) : claimsError ? (
                  <p style={{ color: "red" }}>{claimsError}</p>
                ) : claims.length === 0 ? (
                  <p>No students have requested this item yet.</p>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gap: "14px",
                      marginTop: "18px",
                    }}
                  >
                    {claims.map((claim) => {
                      const requester =
                        claim.requestedBy &&
                        typeof claim.requestedBy === "object"
                          ? claim.requestedBy
                          : null;

                      const claimId = claim._id || claim.id;

                      return (
                        <div
                          key={claimId}
                          style={{
                            padding: "14px",
                            border: "1px solid #e2e8f0",
                            borderRadius: "12px",
                            textAlign: "left",
                          }}
                        >
                          <strong>
                            {requester?.name || "Student"}
                          </strong>

                          <p style={{ margin: "6px 0" }}>
                            Student ID:{" "}
                            {requester?.studentId || "Not provided"}
                          </p>

                          <p style={{ margin: "6px 0" }}>
                            Status: {claim.status || "PENDING"}
                          </p>

                          {claim.status === "PENDING" && (
                            <div
                              style={{
                                display: "flex",
                                gap: "10px",
                                marginTop: "12px",
                              }}
                            >
                              <button
                                className="primary-btn"
                                disabled={claimActionLoading}
                                onClick={() =>
                                  handleClaimDecision(
                                    claimId,
                                    "ACCEPTED"
                                  )
                                }
                              >
                                Accept
                              </button>

                              <button
                                className="secondary-btn"
                                disabled={claimActionLoading}
                                onClick={() =>
                                  handleClaimDecision(
                                    claimId,
                                    "REJECTED"
                                  )
                                }
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
