// ===============================
// 1.           DATA
// ===============================

// Where is the server? Pick the right address depending on where the app is running.
const isLocal = ["localhost", "127.0.0.1", ""].includes(window.location.hostname); // running on my computer?

const BASE_URL = isLocal
    ? "http://localhost:3000"                              // on my computer → use my local server
    : "https://ticket-tracker-app-sxui.onrender.com";      // online → use the real server on Render

const API_URL = `${BASE_URL}/api/tickets`;                 // the tickets window
const AUTH_URL = `${BASE_URL}/api/auth`;                   // the login window

let token = localStorage.getItem("token");                             // the keycard 🪪 (or null if not logged in)
let currentUser = JSON.parse(localStorage.getItem("user") || "null");  // who is logged in (or null)

// The tickets (filled in from the server)
let tickets = [];

// ===============================
// 2.        FUNCTIONS
// ===============================

// Build one ticket card element
function createTicketCard(ticket) {
    const card = document.createElement("article");        // make a new card
    card.className = "ticket-card";                        // give it the card style

    card.innerHTML = `
        <h3></h3>
        <p></p>
        <span class="badge priority-${ticket.priority}">${ticket.priority}</span>
        <span class="badge status-${ticket.status}">${ticket.status}</span>
        <time datetime="${ticket.createdAt.slice(0, 10)}">${ticket.createdAt.slice(0, 10)}</time>

        <select class="status-select" aria-label="Change status">
            <option value="open">Open</option>
            <option value="in-progress">In Progress</option>
            <option value="closed">Closed</option>
        </select>

        <button class="delete-btn" type="button">Delete</button>
    `;

    // Use textContent for text typed by users, so it can never run as HTML
    card.querySelector("h3").textContent = ticket.title;
    card.querySelector("p").textContent = ticket.description;

    // Status dropdown: show the current status, update on change
    const statusSelect = card.querySelector(".status-select");   // find this card's dropdown
    statusSelect.value = ticket.status;                          // show the ticket's real status
    statusSelect.addEventListener("change", function () {
        updateStatus(ticket._id, statusSelect.value);            // send the new status to the server
    });

    // Delete button
    const deleteBtn = card.querySelector(".delete-btn");         // find this card's Delete button
    deleteBtn.addEventListener("click", function () {
        deleteTicket(ticket._id);                                // delete this ticket
    });

    // Requesters can't change status or delete, so hide those controls
    if (currentUser.role !== "tech") {   // not a tech?
        statusSelect.hidden = true;      // hide the status dropdown
        deleteBtn.hidden = true;         // hide the Delete button
    }

    return card;                         // hand back the finished card
}

// Returns only the tickets that match the search and status filter
function getVisibleTickets() {
    const searchText = document.querySelector("#search").value.toLowerCase(); // what they typed
    const statusFilter = document.querySelector("#status-filter").value;      // which status they picked

    return tickets.filter(function (t) {
        const matchesStatus = statusFilter === "all" || t.status === statusFilter; // right status?
        const matchesSearch = t.title.toLowerCase().includes(searchText);         // title matches?
        return matchesStatus && matchesSearch;                                    // keep only if both are true
    });
}

// Draw the visible tickets on the page
function renderTickets() {
    const list = document.querySelector("#ticket-list");   // find the list container
    list.innerHTML = "";                                    // clear the old cards

    const visibleTickets = getVisibleTickets();             // get only the matching tickets

    visibleTickets.forEach(function (ticket) {
        const card = createTicketCard(ticket);              // build a card
        list.appendChild(card);                             // put it on the screen
    });
}

// Change a ticket's status on the server, then show the fresh list
async function updateStatus(id, newStatus) {
    await fetch(`${API_URL}/${id}`, {                      // the address of ONE ticket
        method: "PATCH",                                   // PATCH = change part of something
        headers: authHeaders(),                            // JSON + keycard 🪪
        body: JSON.stringify({ status: newStatus }),       // send only the new status
    });

    await loadTickets();                                   // get the fresh list and show it
}

// Delete a ticket on the server after the user confirms
async function deleteTicket(id) {
    // 1. ASK FIRST
    if (!confirm("Are you sure you want to DELETE this ticket?")) {
        return;                                            // Cancel → stop, delete nothing
    }

    // 2. TELL THE SERVER TO DELETE IT
    await fetch(`${API_URL}/${id}`, {
        method: "DELETE",                                  // DELETE = remove it
        headers: authHeaders(),                            // show the keycard 🪪
    });

    // 3. GET THE FRESH LIST AND SHOW IT
    await loadTickets();
}

// Get the tickets from the server (showing the keycard), then draw them
async function loadTickets() {
    const response = await fetch(API_URL, { headers: authHeaders() }); // ask, and show the keycard

    if (!response.ok) {          // keycard rejected? (missing, fake, or expired)
        logout();                // throw it away and show the login form
        return;                  // stop here
    }

    tickets = await response.json();   // open the answer and put it in tickets
    renderTickets();                   // show them on the screen
}

// Show the ticket app (after logging in)
function showApp() {
    document.querySelector("#help-box").hidden = true;        // ✨ NEW: hide the "How to try it" box
    document.querySelector("#login-section").hidden = true;   // hide the login form
    document.querySelector("#signup-section").hidden = true;  // hide the sign-up form
    document.querySelector("#app").hidden = false;            // show the ticket app
    document.querySelector("#user-bar").hidden = false;       // show the name + Log out bar
    document.querySelector("#user-name").textContent =
        `${currentUser.name} (${currentUser.role})`;          // like "Test User (tech)"
}

// Show the login form (when nobody is logged in)
function showLogin() {
    document.querySelector("#help-box").hidden = false;       // ✨ NEW: show the "How to try it" box
    document.querySelector("#login-section").hidden = false;  // show the login form
    document.querySelector("#signup-section").hidden = true;  // hide the sign-up form
    document.querySelector("#app").hidden = true;             // hide the ticket app
    document.querySelector("#user-bar").hidden = true;        // hide the name + Log out bar
}

// Show the sign-up form (when someone clicks "Sign up")
function showSignup() {
    document.querySelector("#help-box").hidden = false;       // ✨ NEW: show the "How to try it" box
    document.querySelector("#login-section").hidden = true;   // hide the login form
    document.querySelector("#signup-section").hidden = false; // show the sign-up form
    document.querySelector("#app").hidden = true;             // hide the ticket app
    document.querySelector("#user-bar").hidden = true;        // hide the name + Log out bar
}

// Build the headers for every ticket request: "it's JSON" + "here's my keycard"
function authHeaders() {
    return {
        "Content-Type": "application/json",     // the body (if any) is JSON
        "Authorization": `Bearer ${token}`,     // show the keycard 🪪
    };
}

// Log in with an email + password.
// Gives back an error message, or "" (empty) if it worked.
async function logIn(email, password) {
    const response = await fetch(`${AUTH_URL}/login`, {               // send to the login window
        method: "POST",                                               // POST = send something
        headers: { "Content-Type": "application/json" },              // it's JSON (no keycard yet!)
        body: JSON.stringify({ email: email, password: password }),   // pack it as text
    });

    const data = await response.json();                               // open the server's reply

    if (!response.ok) {                                               // didn't work?
        return data.error;                                            // give back the server's message
    }

    token = data.token;                                               // keep the keycard 🪪
    currentUser = data.user;                                          // remember who logged in
    localStorage.setItem("token", token);                             // keycard in your pocket 👖
    localStorage.setItem("user", JSON.stringify(currentUser));        // remember the user too

    showApp();                                                        // switch to the ticket app
    await loadTickets();                                              // get the tickets
    return "";                                                        // "" = no error, it worked!
}

// Log out: throw away the keycard and go back to the login form
function logout() {
    token = null;                               // forget the keycard
    currentUser = null;                         // forget who it was
    localStorage.removeItem("token");           // take the keycard out of your pocket
    localStorage.removeItem("user");            // forget the saved user
    tickets = [];                               // clear the tickets list
    showLogin();                                // show the login form again
}

// ✨ NEW: Wake up the free server early 🔔
// The server naps when nobody uses it. Pinging it as soon as the page opens
// means it's waking up while the visitor reads and types.
function wakeUpServer() {
    fetch(BASE_URL).catch(function () {});      // knock on the door; ignore any error (it's just a wake-up call)
}

// ✨ NEW: Show a "please wait" message on a button, or put it back to normal
function setButtonLoading(button, isLoading, loadingText, normalText) {
    button.disabled = isLoading;                          // can't click it again while waiting
    button.textContent = isLoading ? loadingText : normalText; // swap the text
}

// ===============================
// 3.     EVENT LISTENERS
// ===============================

// New ticket form
const form = document.querySelector("#ticket-form");      // find the NEW TICKET form
form.addEventListener("submit", async function (event) {  // async = this function can wait
    event.preventDefault();                                // stop the page reload

    // Read the 4 values
    const title = document.querySelector("#title").value;
    const description = document.querySelector("#description").value;
    const priority = document.querySelector("#priority").value;
    const category = document.querySelector("#category").value;

    // Stop if the title or description is empty
    const errorMessage = document.querySelector("#form-error");
    if (title.trim() === "" || description.trim() === "") {
        errorMessage.textContent = "Please fill in the title and description.";
        return;
    }
    errorMessage.textContent = "";                         // the check passed, so clear any old error

    // Build the new ticket (only what the user typed)
    const newTicket = {
        title: title,
        description: description,
        priority: priority,
        category: category,
    };

    // Send it to the server, then show the fresh list
    await fetch(API_URL, {
        method: "POST",                                    // POST = create something new
        headers: authHeaders(),                            // JSON + keycard 🪪
        body: JSON.stringify(newTicket),                   // pack the ticket into text
    });

    await loadTickets();                                   // get the fresh list
    form.reset();                                          // clear the form
});

// Redraw the list while typing in the search box
const searchInput = document.querySelector("#search");
searchInput.addEventListener("input", function () {
    renderTickets();
});

// Redraw the list when the status filter changes
const statusFilterSelect = document.querySelector("#status-filter");
statusFilterSelect.addEventListener("change", function () {
    renderTickets();
});

// Login form: check the email + password with the server
const loginForm = document.querySelector("#login-form");               // find the login form
loginForm.addEventListener("submit", async function (event) {          // async = this function can wait
    event.preventDefault();                                            // stop the page reload

    const email = document.querySelector("#login-email").value;        // what they typed
    const password = document.querySelector("#login-password").value;  // what they typed
    const loginError = document.querySelector("#login-error");         // where errors go
    const loginBtn = loginForm.querySelector("button");                // ✨ NEW: the Log In button

    setButtonLoading(loginBtn, true, "Logging in... ⏳", "Log In");    // ✨ NEW: show "please wait"
    loginError.textContent = "";                                       // clear old errors

    try {                                                              // ✨ NEW: try = attempt this...
        const errorText = await logIn(email, password);                // try to log in (shared function)
        loginError.textContent = errorText;                            // show the error, or nothing

        if (errorText === "") {                                        // it worked?
            loginForm.reset();                                         // empty the login boxes
        }
    } catch (error) {                                                  // ✨ NEW: ...if the server can't be reached
        loginError.textContent = "Couldn't reach the server. Please try again in a moment.";
    } finally {                                                        // ✨ NEW: finally = ALWAYS run this, success or not
        setButtonLoading(loginBtn, false, "Logging in... ⏳", "Log In"); // put the button back to normal
    }
});

// "Sign up" link → show the sign-up form
document.querySelector("#show-signup").addEventListener("click", function (event) {
    event.preventDefault();   // stop the link's normal jump (href="#")
    showSignup();             // switch to the sign-up form
});

// Sign-up form: create the account, then log in automatically
const signupForm = document.querySelector("#signup-form");             // find the sign-up form
signupForm.addEventListener("submit", async function (event) {         // async = this function can wait
    event.preventDefault();                                            // stop the page reload

    const name = document.querySelector("#signup-name").value;         // what they typed
    const email = document.querySelector("#signup-email").value;       // what they typed
    const password = document.querySelector("#signup-password").value; // what they typed
    const signupError = document.querySelector("#signup-error");       // where errors go
    const signupBtn = signupForm.querySelector("button");              // ✨ NEW: the Create Account button

    setButtonLoading(signupBtn, true, "Creating account... ⏳", "Create Account"); // ✨ NEW: show "please wait"
    signupError.textContent = "";                                      // clear old errors

    try {                                                              // ✨ NEW: try = attempt this...
        // 1. Create the account
        const response = await fetch(`${AUTH_URL}/register`, {         // send to the sign-up window
            method: "POST",                                            // POST = create something new
            headers: { "Content-Type": "application/json" },           // it's JSON
            body: JSON.stringify({ name: name, email: email, password: password }), // pack it as text
        });

        const data = await response.json();                            // open the server's reply

        if (!response.ok) {                                            // didn't work? (like 409 = email taken)
            signupError.textContent = data.error;                      // show the server's message
            return;                                                    // stop here (finally still runs!)
        }

        // 2. It worked! Log them in automatically
        signupForm.reset();                                            // empty the sign-up boxes
        signupError.textContent = await logIn(email, password);        // log in (shows an error only if it fails)
    } catch (error) {                                                  // ✨ NEW: ...if the server can't be reached
        signupError.textContent = "Couldn't reach the server. Please try again in a moment.";
    } finally {                                                        // ✨ NEW: ALWAYS put the button back
        setButtonLoading(signupBtn, false, "Creating account... ⏳", "Create Account");
    }
});

// "Log in" link → show the login form
document.querySelector("#show-login").addEventListener("click", function (event) {
    event.preventDefault();   // stop the link's normal jump
    showLogin();              // switch back to the login form
});

// Log out button: throw away the keycard
const logoutBtn = document.querySelector("#logout-btn");  // find the Log out button
logoutBtn.addEventListener("click", function () {
    logout();                                             // forget the keycard and show the login form
});

// ===============================
// 4.          START
// ===============================

wakeUpServer();               // ✨ NEW: start waking the server right away 🔔

// Already logged in? Show the app. Otherwise, show the sign-up form.
if (token && currentUser) {   // do we have a keycard AND know who it is?
    showApp();                // yes → show the ticket app
    loadTickets();            // and get the tickets
} else {
    showSignup();             // ✨ NEW: new visitors see "Create Account" first
}