let adminAccounts = TaskAuth.getAccounts();
let activeAdmin = TaskAuth.getCurrentAccount();
if (activeAdmin && activeAdmin.role !== "admin") activeAdmin = null;

function escapeAdminHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function setAdminAuthMessage(message) {
    document.getElementById("adminAuthMessage").textContent = message;
}

function setTeamLeaderMessage(message) {
    document.getElementById("teamLeaderMessage").textContent = message;
}

function setTeamTransferMessage(message) {
    document.getElementById("teamTransferMessage").textContent = message;
}

function updateAdminPage() {
    adminAccounts = TaskAuth.getAccounts();
    let hasAdmin = adminAccounts.some(function(account) {
        return account.role === "admin";
    });
    document.getElementById("firstAdminSetup").style.display = hasAdmin ? "none" : "block";
    document.getElementById("adminLoginForm").style.display = hasAdmin ? "flex" : "none";
    let signedIn = Boolean(activeAdmin && activeAdmin.role === "admin");
    document.getElementById("adminAuthScreen").style.display = signedIn ? "none" : "block";
    document.getElementById("adminWorkspace").style.display = signedIn ? "block" : "none";
    if (!signedIn) return;

    document.getElementById("adminSessionName").textContent =
        activeAdmin.displayName + " (Admin)";
    displayTeamLeaders();
    updateTransferLeaderOptions();
}

async function registerFirstAdmin(event) {
    event.preventDefault();
    if (TaskAuth.getAccounts().some(function(account) {
        return account.role === "admin";
    })) {
        setAdminAuthMessage("An Admin account already exists. Please log in.");
        updateAdminPage();
        return;
    }

    let displayName = document.getElementById("adminDisplayName").value.trim();
    if (!displayName) {
        setAdminAuthMessage("Enter the Admin name.");
        return;
    }

    try {
        let account = await TaskAuth.createAccount({
            displayName: displayName,
            username: document.getElementById("adminUsername").value,
            password: document.getElementById("adminPassword").value,
            role: "admin"
        });
        TaskAuth.setSession(account.username);
        activeAdmin = account;
        document.getElementById("firstAdminForm").reset();
        setAdminAuthMessage("");
        updateAdminPage();
    } catch (error) {
        setAdminAuthMessage(error.message);
    }
}

async function loginAdmin(event) {
    event.preventDefault();
    try {
        let account = await TaskAuth.authenticate(
            document.getElementById("loginUsername").value,
            document.getElementById("loginPassword").value
        );
        if (!account || account.role !== "admin") {
            TaskAuth.clearSession();
            setAdminAuthMessage("Admin username or password is incorrect.");
            return;
        }
        activeAdmin = account;
        document.getElementById("adminLoginForm").reset();
        setAdminAuthMessage("");
        updateAdminPage();
    } catch (error) {
        console.error("Admin login failed.", error);
        setAdminAuthMessage("Login could not be completed. Please try again.");
    }
}

async function createTeamLeader(event) {
    event.preventDefault();
    if (!activeAdmin || activeAdmin.role !== "admin") {
        setTeamLeaderMessage("Only the Admin can create Team Leader accounts.");
        return;
    }

    let displayName = document.getElementById("teamLeaderName").value.trim();
    if (!displayName) {
        setTeamLeaderMessage("Enter the Team Leader name.");
        return;
    }
    if (TaskAuth.getAccounts().some(function(account) {
        return account.role === "teamLeader" &&
            account.displayName.toLowerCase() === displayName.toLowerCase();
    })) {
        setTeamLeaderMessage("A Team Leader with this name already exists.");
        return;
    }

    try {
        let account = await TaskAuth.createAccount({
            displayName: displayName,
            username: document.getElementById("teamLeaderUsername").value,
            password: document.getElementById("teamLeaderPassword").value,
            role: "teamLeader"
        });
        let leaders = loadLegacyTeamLeaders();
        if (!leaders.some(function(leader) {
            return leader.toLowerCase() === displayName.toLowerCase();
        })) {
            leaders.push(displayName);
            localStorage.setItem("teamLeaders", JSON.stringify(leaders));
        }
        adminAccounts = TaskAuth.getAccounts();
        document.getElementById("teamLeaderForm").reset();
        setTeamLeaderMessage("Team Leader account created for " + account.username + ".");
        displayTeamLeaders();
        updateTransferLeaderOptions();
    } catch (error) {
        setTeamLeaderMessage(error.message);
    }
}

function loadLegacyTeamLeaders() {
    try {
        let leaders = JSON.parse(localStorage.getItem("teamLeaders"));
        return Array.isArray(leaders) ? leaders.map(String) : [];
    } catch (error) {
        console.error("Unable to read saved Team Leader list.", error);
        return [];
    }
}

function displayTeamLeaders() {
    let list = document.getElementById("teamLeaderList");
    let leaders = loadLegacyTeamLeaders();
    adminAccounts.filter(function(account) {
        return account.role === "teamLeader";
    }).forEach(function(account) {
        if (!leaders.some(function(name) {
            return name.toLowerCase() === account.displayName.toLowerCase();
        })) {
            leaders.push(account.displayName);
        }
    });

    if (!leaders.length) {
        list.innerHTML = "<p>No Team Leaders yet</p>";
        return;
    }

    let memberLeaders = {};
    try {
        memberLeaders = JSON.parse(localStorage.getItem("memberLeaders")) || {};
    } catch (error) {
        console.error("Unable to read Team Member assignments.", error);
    }

    list.innerHTML = leaders.map(function(name) {
        let account = adminAccounts.find(function(item) {
            return item.role === "teamLeader" &&
                item.displayName.toLowerCase() === name.toLowerCase();
        });
        let members = new Set(adminAccounts.filter(function(item) {
            return item.role === "teamMember" &&
                (account && item.teamLeader
                    ? item.teamLeader === account.username
                    : memberLeaders[item.displayName] === name);
        }).map(function(item) { return item.displayName; }));
        Object.keys(memberLeaders).forEach(function(member) {
            if (memberLeaders[member] === name) members.add(member);
        });
        let memberCount = members.size;
        return `
            <div class="member-card">
                <div class="member-details">
                    <strong>${escapeAdminHtml(name)}</strong>
                    <span class="member-role">${account
                        ? "Username: " + escapeAdminHtml(account.username)
                        : "Login not configured"}</span>
                    <span class="member-role">${memberCount} team member${memberCount === 1 ? "" : "s"}</span>
                </div>
            </div>
        `;
    }).join("");
}

function updateTransferLeaderOptions() {
    let leaders = adminAccounts.filter(function(account) {
        return account.role === "teamLeader";
    });
    let source = document.getElementById("transferFromLeader");
    let destination = document.getElementById("transferToLeader");
    let previousSource = source.value;
    let previousDestination = destination.value;

    let options = leaders.map(function(account) {
        return `<option value="${escapeAdminHtml(account.username)}">${escapeAdminHtml(account.displayName)} (${escapeAdminHtml(account.username)})</option>`;
    }).join("");
    source.innerHTML = options;
    destination.innerHTML = options;

    if (leaders.some(function(account) { return account.username === previousSource; })) {
        source.value = previousSource;
    }
    if (leaders.some(function(account) { return account.username === previousDestination; })) {
        destination.value = previousDestination;
    } else if (leaders.length > 1) {
        destination.value = leaders.find(function(account) {
            return account.username !== source.value;
        }).username;
    }
    source.disabled = leaders.length < 2;
    destination.disabled = leaders.length < 2;
    document.querySelector("#teamTransferForm button[type='submit']").disabled = leaders.length < 2;
}

function readTransferStorage(key, fallback, expectedType) {
    let stored = localStorage.getItem(key);
    if (stored === null) return fallback;
    let value;
    try {
        value = JSON.parse(stored);
    } catch (error) {
        throw new Error("Cannot transfer members because saved " + key + " data is invalid.");
    }
    if (expectedType === "array" ? !Array.isArray(value) :
        (!value || typeof value !== "object" || Array.isArray(value))) {
        throw new Error("Cannot transfer members because saved " + key + " data is invalid.");
    }
    return value;
}

function transferTeamMembers(event) {
    event.preventDefault();
    if (!activeAdmin || activeAdmin.role !== "admin") {
        setTeamTransferMessage("Only the Admin can transfer Team Members.");
        return;
    }

    let source = adminAccounts.find(function(account) {
        return account.role === "teamLeader" &&
            account.username === document.getElementById("transferFromLeader").value;
    });
    let destination = adminAccounts.find(function(account) {
        return account.role === "teamLeader" &&
            account.username === document.getElementById("transferToLeader").value;
    });
    if (!source || !destination || source.username === destination.username) {
        setTeamTransferMessage("Choose two different Team Leaders.");
        return;
    }

    try {
        let accounts = readTransferStorage("userAccounts", [], "array");
        let teamMembers = readTransferStorage("teamMembers", [], "array");
        let memberLeaders = readTransferStorage("memberLeaders", {}, "object");
        let tasks = readTransferStorage("tasks", [], "array");
        let sourceDisplayName = source.displayName.toLowerCase();
        let memberAccounts = accounts.filter(function(account) {
            return account.role === "teamMember" &&
                (account.teamLeader === source.username ||
                    (!account.teamLeader &&
                        String(memberLeaders[account.displayName] || "").toLowerCase() === sourceDisplayName));
        });
        let memberNames = new Set(memberAccounts.map(function(account) {
            return account.displayName;
        }));
        teamMembers.forEach(function(name) {
            let memberName = String(name);
            let memberAccount = accounts.find(function(account) {
                return account.role === "teamMember" &&
                    account.displayName.toLowerCase() === memberName.toLowerCase();
            });
            if (String(memberLeaders[memberName] || "").toLowerCase() === sourceDisplayName &&
                (!memberAccount || !memberAccount.teamLeader ||
                    memberAccount.teamLeader === source.username)) {
                memberNames.add(memberName);
            }
        });

        if (memberNames.size === 0) {
            setTeamTransferMessage("No Team Members are currently assigned to " + source.displayName + ".");
            return;
        }

        if (!window.confirm(
            "Transfer " + memberNames.size + " Team Member(s) and their assigned tasks from " +
            source.displayName + " to " + destination.displayName + "?"
        )) return;

        accounts.forEach(function(account) {
            if (account.role === "teamMember" && memberNames.has(account.displayName)) {
                account.teamLeader = destination.username;
            }
        });
        memberNames.forEach(function(member) {
            memberLeaders[member] = destination.displayName;
        });
        tasks.forEach(function(task) {
            if (task && memberNames.has(task.assignee)) {
                task.teamLeader = destination.username;
            }
        });

        localStorage.setItem("userAccounts", JSON.stringify(accounts));
        localStorage.setItem("teamMembers", JSON.stringify(teamMembers));
        localStorage.setItem("memberLeaders", JSON.stringify(memberLeaders));
        localStorage.setItem("tasks", JSON.stringify(tasks));

        adminAccounts = TaskAuth.getAccounts();
        setTeamTransferMessage(
            memberNames.size + " Team Member(s) and their assigned tasks transferred to " +
            destination.displayName + "."
        );
        displayTeamLeaders();
        updateTransferLeaderOptions();
    } catch (error) {
        console.error("Team Member transfer failed.", error);
        setTeamTransferMessage(error.message || "Transfer failed. Check the saved browser data.");
    }
}

function adminLogout() {
    TaskAuth.clearSession();
    activeAdmin = null;
    document.getElementById("adminLoginForm").reset();
    updateAdminPage();
}

document.getElementById("firstAdminForm").addEventListener("submit", registerFirstAdmin);
document.getElementById("adminLoginForm").addEventListener("submit", loginAdmin);
document.getElementById("teamLeaderForm").addEventListener("submit", createTeamLeader);
document.getElementById("teamTransferForm").addEventListener("submit", transferTeamMembers);
updateAdminPage();
