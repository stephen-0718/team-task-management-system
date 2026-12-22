function pageForRole(role) {
    if (role === "admin") return "admin.html";
    if (role === "teamLeader") return "team-leader.html";
    if (role === "teamMember") return "team-member.html";
    return "";
}

function routeToAccount(account) {
    let destination = pageForRole(account.role);
    if (destination) {
        window.location.replace(destination);
        return true;
    }
    return false;
}

function showLoginMessage(message) {
    document.getElementById("loginMessage").textContent = message;
}

let existingAccount = TaskAuth.getCurrentAccount();
if (existingAccount) {
    if (!routeToAccount(existingAccount)) TaskAuth.clearSession();
} else if (localStorage.getItem("activeAccountUsername")) {
    TaskAuth.clearSession();
}

document.getElementById("loginForm").addEventListener("submit", async function(event) {
    event.preventDefault();
    try {
        let account = await TaskAuth.authenticate(
            document.getElementById("loginUsername").value,
            document.getElementById("loginPassword").value
        );
        if (!account) {
            showLoginMessage("Username or password is incorrect.");
            return;
        }
        routeToAccount(account);
    } catch (error) {
        console.error("Login failed.", error);
        showLoginMessage("Login could not be completed. Please try again.");
    }
});
