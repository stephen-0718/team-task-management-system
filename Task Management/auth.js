(function(global) {
    const accountsKey = "userAccounts";
    const sessionKey = "activeAccountUsername";
    const validRoles = ["admin", "teamLeader", "teamMember"];

    function loadAccounts() {
        try {
            let accounts = JSON.parse(localStorage.getItem(accountsKey));
            return Array.isArray(accounts) ? accounts.filter(function(account) {
                return account &&
                    typeof account.username === "string" &&
                    validRoles.includes(account.role) &&
                    typeof account.passwordSalt === "string" &&
                    typeof account.passwordHash === "string";
            }) : [];
        } catch (error) {
            console.error("Unable to read saved user accounts.", error);
            return [];
        }
    }

    function bytesToHex(bytes) {
        return Array.from(bytes).map(function(byte) {
            return byte.toString(16).padStart(2, "0");
        }).join("");
    }

    function hexToBytes(hex) {
        let bytes = new Uint8Array(hex.length / 2);
        for (let index = 0; index < bytes.length; index++) {
            bytes[index] = parseInt(hex.slice(index * 2, index * 2 + 2), 16);
        }
        return bytes;
    }

    async function hashPassword(password, saltHex) {
        let key = await crypto.subtle.importKey(
            "raw",
            new TextEncoder().encode(password),
            "PBKDF2",
            false,
            ["deriveBits"]
        );
        let bits = await crypto.subtle.deriveBits({
            name: "PBKDF2",
            salt: hexToBytes(saltHex),
            iterations: 210000,
            hash: "SHA-256"
        }, key, 256);
        return bytesToHex(new Uint8Array(bits));
    }

    function usernameIsValid(username) {
        return /^[A-Za-z0-9._-]{3,30}$/.test(username);
    }

    async function createAccount(details) {
        let username = details.username.trim().toLowerCase();
        if (!usernameIsValid(username)) {
            throw new Error("Username must be 3-30 characters using letters, numbers, dots, underscores or hyphens.");
        }
        if (details.password.length < 8) {
            throw new Error("Password must contain at least 8 characters.");
        }

        let accounts = loadAccounts();
        if (accounts.some(function(account) {
            return account.username.toLowerCase() === username;
        })) {
            throw new Error("This username is already in use.");
        }

        let passwordSalt = bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
        let account = {
            username: username,
            displayName: details.displayName.trim(),
            role: details.role,
            passwordSalt: passwordSalt,
            passwordHash: await hashPassword(details.password, passwordSalt),
            teamLeader: details.teamLeader || ""
        };

        accounts = loadAccounts();
        if (accounts.some(function(existingAccount) {
            return existingAccount.username.toLowerCase() === username;
        })) {
            throw new Error("This username is already in use.");
        }

        accounts.push(account);
        localStorage.setItem(accountsKey, JSON.stringify(accounts));
        return account;
    }

    async function authenticate(username, password) {
        let normalizedUsername = username.trim().toLowerCase();
        let account = loadAccounts().find(function(item) {
            return item.username.toLowerCase() === normalizedUsername;
        });
        if (!account) return null;

        let candidateHash = await hashPassword(password, account.passwordSalt);
        if (candidateHash !== account.passwordHash) return null;
        setSession(account.username);
        return account;
    }

    function setSession(username) {
        localStorage.setItem(sessionKey, username);
    }

    function getCurrentAccount() {
        let username = localStorage.getItem(sessionKey);
        if (!username) return null;
        return loadAccounts().find(function(account) {
            return account.username === username;
        }) || null;
    }

    function clearSession() {
        localStorage.removeItem(sessionKey);
    }

    function removeAccount(username) {
        let accounts = loadAccounts().filter(function(account) {
            return account.username !== username;
        });
        localStorage.setItem(accountsKey, JSON.stringify(accounts));
        return accounts;
    }

    global.TaskAuth = {
        authenticate: authenticate,
        clearSession: clearSession,
        createAccount: createAccount,
        getAccounts: loadAccounts,
        getCurrentAccount: getCurrentAccount,
        removeAccount: removeAccount,
        setSession: setSession
    };

    document.querySelectorAll("[data-password-toggle]").forEach(function(button) {
        let passwordInput = document.getElementById(button.dataset.passwordToggle);
        if (!passwordInput) return;
        button.addEventListener("click", function() {
            let isVisible = passwordInput.type === "password";
            passwordInput.type = isVisible ? "text" : "password";
            button.classList.toggle("is-visible", isVisible);
            button.setAttribute("aria-label", isVisible ? "Hide password" : "Show password");
            button.setAttribute("aria-pressed", String(isVisible));
        });
    });
})(window);
