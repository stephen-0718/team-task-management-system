function loadLocalArray(key) {
    try {
        let value = JSON.parse(localStorage.getItem(key));
        return Array.isArray(value) ? value : [];
    } catch (error) {
        return [];
    }
}

let tasks = loadLocalArray("tasks");
let teamMembers = loadLocalArray("teamMembers").map(function(member) {
    return String(member).trim();
}).filter(function(member, index, all) {
    return member !== "" && all.findIndex(function(item) {
        return item.toLowerCase() === member.toLowerCase();
    }) === index;
});
let memberLeaders;
try {
    memberLeaders = JSON.parse(localStorage.getItem("memberLeaders"));
} catch (error) {
    memberLeaders = {};
}
if (!memberLeaders || typeof memberLeaders !== "object" || Array.isArray(memberLeaders)) {
    memberLeaders = {};
}
let teamRoles = JSON.parse(localStorage.getItem("teamRoles"));
if (!teamRoles || typeof teamRoles !== "object" || Array.isArray(teamRoles)) {
    teamRoles = {};
}
let currentAccount = TaskAuth.getCurrentAccount();
let editingIndex = -1;
let selectedMemberFilter = "";

tasks = tasks.map(function(task) {
    return Object.assign({
        description: "",
        date: "",
        priority: "Low",
        status: "Pending",
        assignee: "",
        teamLeader: "",
        category: "",
        subtasks: [],
        tags: [],
        estimate: 0,
        recurrence: "None",
        pinned: false,
        comments: [],
        createdAt: Date.now()
    }, task, {
        title: String(task.title || ""),
        description: String(task.description || ""),
        date: String(task.date || ""),
        priority: ["Low", "Medium", "High"].includes(task.priority) ? task.priority : "Low",
        status: ["Pending", "In Progress", "Completed"].includes(task.status) ? task.status : "Pending",
        assignee: String(task.assignee || ""),
        teamLeader: String(task.teamLeader || ""),
        category: String(task.category || ""),
        subtasks: Array.isArray(task.subtasks) ? task.subtasks.map(function(subtask) {
            return typeof subtask === "string"
                ? { text: subtask, completed: false }
                : { text: String(subtask.text || ""), completed: Boolean(subtask.completed) };
        }).filter(function(subtask) { return subtask.text; }) : [],
        tags: Array.isArray(task.tags) ? task.tags.map(String) : [],
        estimate: Math.max(0, Number(task.estimate) || 0),
        recurrence: ["None", "Daily", "Weekly", "Monthly"].includes(task.recurrence)
            ? task.recurrence : "None",
        pinned: Boolean(task.pinned),
        comments: Array.isArray(task.comments) ? task.comments.filter(function(comment) {
            return comment && typeof comment.text === "string";
        }).map(function(comment) {
            return {
                text: String(comment.text),
                author: String(comment.author || ""),
                createdAt: String(comment.createdAt || "")
            };
        }) : [],
        createdAt: Number(task.createdAt) || Date.now()
    });
});

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function saveTasks() {
    localStorage.setItem("tasks", JSON.stringify(tasks));
}

function getVisibleTasks() {
    if (!currentAccount) return [];
    if (currentAccount.role === "teamMember") {
        return tasks.filter(function(task) {
            return task.assignee === currentAccount.displayName;
        });
    }
    if (currentAccount.role === "teamLeader") {
        return tasks.filter(function(task) {
            if (task.teamLeader) return task.teamLeader === currentAccount.username;
            return !task.assignee || memberLeaders[task.assignee] === currentAccount.displayName;
        });
    }
    return [];
}

function canViewTask(task) {
    return getVisibleTasks().includes(task);
}

function canManageTask(task) {
    return currentAccount &&
        currentAccount.role === "teamLeader" &&
        canViewTask(task);
}

function showForm() {
    if (!currentAccount || currentAccount.role !== "teamLeader") return;
    editingIndex = -1;
    clearForm();
    document.getElementById("taskFormTitle").innerText = "Add New Task";
    document.getElementById("taskForm").style.display = "block";
    document.getElementById("taskTitle").focus();
}

function hideForm() {
    document.getElementById("taskForm").style.display = "none";
    editingIndex = -1;
    clearForm();
}

function clearForm() {
    document.getElementById("taskTitle").value = "";
    document.getElementById("taskDescription").value = "";
    document.getElementById("taskDate").value = "";
    document.getElementById("taskCategory").value = "";
    document.getElementById("taskEstimate").value = "";
    document.getElementById("taskRecurrence").value = "None";
    document.getElementById("taskSubtasks").value = "";
    document.getElementById("taskPriority").value = "Low";
    document.getElementById("taskStatus").value = "Pending";
    document.getElementById("taskAssignee").value = "";
}

function addTask() {
    if (!currentAccount || currentAccount.role !== "teamLeader") {
        alert("Only a Team Leader can create or edit tasks.");
        return;
    }
    if (editingIndex !== -1 && !canManageTask(tasks[editingIndex])) {
        alert("You can only edit tasks managed by your team.");
        return;
    }

    let title = document.getElementById("taskTitle").value.trim();
    let description = document.getElementById("taskDescription").value.trim();
    let date = document.getElementById("taskDate").value;
    let category = document.getElementById("taskCategory").value.trim();
    let estimate = Math.max(0, Number(document.getElementById("taskEstimate").value) || 0);
    let recurrence = document.getElementById("taskRecurrence").value;
    let priority = document.getElementById("taskPriority").value;
    let selectedStatus = document.getElementById("taskStatus").value;
    let existingTask = editingIndex === -1 ? null : tasks[editingIndex];
    let status = ["Pending", "In Progress"].includes(selectedStatus)
        ? selectedStatus
        : existingTask && existingTask.status === "Completed" ? "Completed" : "Pending";
    let assignee = document.getElementById("taskAssignee").value;
    let subtasks = document.getElementById("taskSubtasks").value
        .split("\n")
        .map(function(text) { return text.trim(); })
        .filter(function(text) { return text !== ""; })
        .map(function(text) { return { text: text, completed: false }; });

    if (editingIndex !== -1) {
        let existingSubtasks = tasks[editingIndex].subtasks || [];
        subtasks = subtasks.map(function(subtask) {
            let existing = existingSubtasks.find(function(item) {
                return item.text === subtask.text;
            });
            return existing ? existing : subtask;
        });
    }

    if (title === "") {
        alert("Please enter task title");
        document.getElementById("taskTitle").focus();
        return;
    }
    if (assignee && !getVisibleTeamMembers().includes(assignee)) {
        alert("Assign tasks only to a member of your team.");
        return;
    }

    let task = {
        title,
        description,
        date,
        category,
        estimate,
        priority,
        status,
        assignee,
        tags: editingIndex === -1 ? [] : (tasks[editingIndex].tags || []),
        teamLeader: editingIndex === -1
            ? currentAccount.username
            : (tasks[editingIndex].teamLeader || currentAccount.username),
        subtasks,
        recurrence,
        pinned: editingIndex === -1 ? false : tasks[editingIndex].pinned,
        comments: editingIndex === -1 ? [] : (tasks[editingIndex].comments || []),
        createdAt: editingIndex === -1 ? Date.now() : tasks[editingIndex].createdAt
    };

    if (editingIndex === -1) {
        tasks.push(task);
    } else {
        tasks[editingIndex] = task;
    }

    saveTasks();
    hideForm();
    displayTasks();
}

function checkOverdue(task) {
    let today = getToday();
    return task.date !== "" && task.date < today && task.status !== "Completed";
}

function getToday() {
    let today = new Date();
    let offset = today.getTimezoneOffset();
    return new Date(today.getTime() - offset * 60000).toISOString().split("T")[0];
}

function getDateOffset(days) {
    let date = new Date();
    date.setDate(date.getDate() + days);
    let offset = date.getTimezoneOffset();
    return new Date(date.getTime() - offset * 60000).toISOString().split("T")[0];
}

function getFilteredTasks() {
    let searchValue = document.getElementById("searchInput").value.toLowerCase();
    let statusValue = document.getElementById("statusFilter").value;
    let priorityValue = document.getElementById("priorityFilter").value;
    let dueValue = document.getElementById("dueFilter").value;
    let today = getToday();
    let nextWeek = getDateOffset(7);

    let filtered = getVisibleTasks().filter(function(task) {
        let text = (
            task.title + " " +
            task.description + " " +
            (task.category || "") + " " +
            (task.tags || []).join(" ") + " " +
            (task.assignee || "")
        ).toLowerCase();
        let searchMatch = text.includes(searchValue);
        let statusMatch = statusValue === "All" || task.status === statusValue;
        let memberMatch = !selectedMemberFilter || task.assignee === selectedMemberFilter;
        let priorityMatch = priorityValue === "All" || task.priority === priorityValue;
        let dueMatch = dueValue === "All";
        if (dueValue === "Overdue") dueMatch = checkOverdue(task);
        if (dueValue === "Today") dueMatch = task.date === today && task.status !== "Completed";
        if (dueValue === "Upcoming") dueMatch =
            task.date >= today && task.date <= nextWeek && task.status !== "Completed";
        if (dueValue === "NoDate") dueMatch = !task.date;
        return searchMatch && statusMatch && memberMatch && priorityMatch && dueMatch;
    });
    return filtered.sort(function(a, b) {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
        return 0;
    });
}

function displayTasks() {
    updateCounts();
    updateProgress();
    updateAssigneeOptions();
    updateWorkload();

    let container = document.getElementById("taskContainer");
    let filteredTasks = getFilteredTasks();
    container.innerHTML = "";

    if (filteredTasks.length === 0) {
        container.innerHTML = "<p>No matching tasks found</p>";
        return;
    }

    filteredTasks.forEach(function(task) {
        let index = tasks.indexOf(task);
        let isTeamLeader = currentAccount.role === "teamLeader";
        let statusClass = task.status.toLowerCase().replace(" ", "-");
        let assignee = task.assignee || "Unassigned";
        let category = task.category || "Uncategorized";
        let tags = task.tags || [];
        let estimate = Number(task.estimate) || 0;
        let subtasks = task.subtasks || [];
        let completedSubtasks = subtasks.filter(function(subtask) {
            return subtask.completed;
        }).length;
        let subtaskHtml = "";
        if (subtasks.length) {
            subtaskHtml = '<div class="subtask-section">';
            subtasks.forEach(function(subtask, subtaskIndex) {
                subtaskHtml += `
                    <label>
                        <input type="checkbox"
                            ${subtask.completed ? "checked" : ""}
                            onchange="toggleSubtask(${index}, ${subtaskIndex})">
                        ${escapeHtml(subtask.text)}
                    </label>
                `;
            });
            subtaskHtml += `<div class="subtask-progress">${completedSubtasks}/${subtasks.length} subtasks complete</div></div>`;
        }
        let tagHtml = tags.length
            ? `<div class="tag-list">${tags.map(function(tag) {
                return `<span class="tag-badge">#${escapeHtml(tag)}</span>`;
            }).join("")}</div>`
            : "";
        let comments = task.comments || [];
        let commentHtml = `
            <div class="comment-section">
                <strong>Comments (${comments.length})</strong>
                <div class="comment-list">
                    ${comments.length ? comments.map(function(comment) {
                        return `<div class="comment-item">
                            ${comment.author ? escapeHtml(comment.author) + ": " : ""}${escapeHtml(comment.text)}
                            <time>${escapeHtml(comment.createdAt)}</time>
                        </div>`;
                    }).join("") : '<p>No comments yet</p>'}
                </div>
                <div class="comment-form">
                    <input type="text" id="comment-${index}" placeholder="Add a comment..." aria-label="Add a comment"
                        onkeydown="if(event.key === 'Enter'){event.preventDefault();addComment(${index});}">
                    <button type="button" onclick="addComment(${index})">Add</button>
                </div>
            </div>
        `;

        container.innerHTML += `
            <div class="task-card">
                <h3>${escapeHtml(task.title)}</h3>
                <p>${escapeHtml(task.description || "No description")}</p>
                <p>Due Date: ${task.date ? escapeHtml(task.date) : "Not set"}</p>
                ${task.recurrence && task.recurrence !== "None" ? `<p>Repeats: ${escapeHtml(task.recurrence)}</p>` : ""}
                ${checkOverdue(task) ? '<p class="overdue">Overdue Task!</p>' : ""}
                <div class="task-meta">
                    <span class="priority ${task.priority.toLowerCase()}">${escapeHtml(task.priority)} Priority</span>
                    <span class="category-badge">${escapeHtml(category)}</span>
                    <span class="assignee-badge">Assigned: ${escapeHtml(assignee)}</span>
                    <span class="status-badge ${statusClass}">${escapeHtml(task.status)}</span>
                    ${estimate > 0 ? `<span class="estimate-badge">${estimate}h estimated</span>` : ""}
                </div>
                ${tagHtml}
                ${subtaskHtml}
                ${commentHtml}
                ${isTeamLeader ? `
                    <button class="pin-button ${task.pinned ? "pinned" : ""}"
                        onclick="togglePin(${index})"
                        title="${task.pinned ? "Unpin task" : "Pin task"}">
                        ${task.pinned ? "&#9733;" : "&#9734;"}
                    </button>
                ` : ""}
                <select onchange="changeStatus(${index}, this.value)" aria-label="Task status">
                    <option value="Pending" ${task.status === "Pending" ? "selected" : ""}>Pending</option>
                    <option value="In Progress" ${task.status === "In Progress" ? "selected" : ""}>In Progress</option>
                    <option value="Completed" disabled ${task.status === "Completed" ? "selected" : ""}>Completed by Team Member</option>
                </select>
                ${isTeamLeader ? `
                    <br><br>
                    <button onclick="editTask(${index})">Edit</button>
                    <button onclick="duplicateTask(${index})">Duplicate</button>
                    <button onclick="deleteTask(${index})">Delete</button>
                ` : ""}
            </div>
        `;
    });
}

function searchTasks() {
    displayTasks();
}

function editTask(index) {
    let task = tasks[index];
    if (!task || !canManageTask(task)) return;
    editingIndex = index;
    document.getElementById("taskTitle").value = task.title;
    document.getElementById("taskDescription").value = task.description;
    document.getElementById("taskDate").value = task.date;
    document.getElementById("taskCategory").value = task.category || "";
    document.getElementById("taskEstimate").value = task.estimate || "";
    document.getElementById("taskRecurrence").value = task.recurrence || "None";
    document.getElementById("taskPriority").value = task.priority;
    document.getElementById("taskStatus").value = task.status;
    document.getElementById("taskAssignee").value = task.assignee || "";
    document.getElementById("taskSubtasks").value =
        (task.subtasks || []).map(function(subtask) { return subtask.text; }).join("\n");
    document.getElementById("taskFormTitle").innerText = "Edit Task";
    document.getElementById("taskForm").style.display = "block";
    document.getElementById("taskTitle").focus();
}

function deleteTask(index) {
    if (!tasks[index] || !canManageTask(tasks[index])) return;
    if (confirm("Are you sure you want to delete this task?")) {
        tasks.splice(index, 1);
        saveTasks();
        displayTasks();
    }
}

function changeStatus(index, newStatus) {
    let task = tasks[index];
    if (!task || !canViewTask(task) ||
        !["Pending", "In Progress", "Completed"].includes(newStatus) ||
        (currentAccount.role === "teamLeader" && newStatus === "Completed")) {
        displayTasks();
        return;
    }
    let wasIncomplete = task.status !== "Completed";
    task.status = newStatus;
    if (newStatus === "Completed" && wasIncomplete &&
        task.recurrence && task.recurrence !== "None") {
        createRecurringCopy(task);
    }
    saveTasks();
    displayTasks();
}

function createRecurringCopy(task) {
    let copy = JSON.parse(JSON.stringify(task));
    let baseDate = copy.date ? new Date(copy.date + "T12:00:00") : new Date();

    if (copy.recurrence === "Daily") baseDate.setDate(baseDate.getDate() + 1);
    if (copy.recurrence === "Weekly") baseDate.setDate(baseDate.getDate() + 7);
    if (copy.recurrence === "Monthly") baseDate.setMonth(baseDate.getMonth() + 1);

    let offset = baseDate.getTimezoneOffset();
    copy.date = new Date(baseDate.getTime() - offset * 60000).toISOString().split("T")[0];
    copy.status = "Pending";
    copy.createdAt = Date.now();
    copy.comments = [];
    copy.subtasks = (copy.subtasks || []).map(function(subtask) {
        subtask.completed = false;
        return subtask;
    });
    tasks.push(copy);
}

function togglePin(index) {
    if (!tasks[index] || !canManageTask(tasks[index])) return;
    tasks[index].pinned = !tasks[index].pinned;
    saveTasks();
    displayTasks();
}

function toggleSubtask(taskIndex, subtaskIndex) {
    let task = tasks[taskIndex];
    if (!task || !canViewTask(task) || !task.subtasks[subtaskIndex]) return;
    let subtask = task.subtasks[subtaskIndex];
    subtask.completed = !subtask.completed;
    saveTasks();
    displayTasks();
}

function addComment(index) {
    if (!tasks[index] || !canViewTask(tasks[index])) return;
    let input = document.getElementById("comment-" + index);
    let text = input.value.trim();
    if (!text) return;

    if (!tasks[index].comments) tasks[index].comments = [];
    tasks[index].comments.push({
        text: text,
        author: currentAccount.displayName,
        createdAt: new Date().toLocaleString()
    });
    saveTasks();
    displayTasks();
}

function duplicateTask(index) {
    if (!tasks[index] || !canManageTask(tasks[index])) return;
    let copy = JSON.parse(JSON.stringify(tasks[index]));
    copy.title = copy.title + " (Copy)";
    copy.status = "Pending";
    copy.createdAt = Date.now();
    copy.comments = [];
    copy.subtasks = (copy.subtasks || []).map(function(subtask) {
        subtask.completed = false;
        return subtask;
    });
    tasks.push(copy);
    saveTasks();
    displayTasks();
}

function clearFilters() {
    document.getElementById("searchInput").value = "";
    document.getElementById("statusFilter").value = "All";
    document.getElementById("priorityFilter").value = "All";
    document.getElementById("dueFilter").value = "All";
    selectedMemberFilter = "";
    displayTasks();
}

function updateCounts() {
    let visibleTasks = getVisibleTasks();
    document.getElementById("totalCount").innerText = visibleTasks.length;
    document.getElementById("pendingCount").innerText =
        visibleTasks.filter(function(task) { return task.status === "Pending"; }).length;
    document.getElementById("progressCount").innerText =
        visibleTasks.filter(function(task) { return task.status === "In Progress"; }).length;
    document.getElementById("completedCount").innerText =
        visibleTasks.filter(function(task) { return task.status === "Completed"; }).length;
    document.getElementById("overdueCount").innerText =
        visibleTasks.filter(function(task) { return checkOverdue(task); }).length;
    let remaining = visibleTasks
        .filter(function(task) { return task.status !== "Completed"; })
        .reduce(function(total, task) { return total + (Number(task.estimate) || 0); }, 0);
    document.getElementById("remainingHours").innerText =
        Number.isInteger(remaining) ? remaining + "h" : remaining.toFixed(1) + "h";
}

function updateProgress() {
    let visibleTasks = getVisibleTasks();
    let completed = visibleTasks.filter(function(task) {
        return task.status === "Completed";
    }).length;
    let percentage = visibleTasks.length ? Math.round((completed / visibleTasks.length) * 100) : 0;
    document.getElementById("progressFill").style.width = percentage + "%";
    document.getElementById("progressText").innerText = percentage + "% Completed";
}

function exportBackup() {
    if (!currentAccount || currentAccount.role !== "teamLeader") return;
    let visibleMembers = getVisibleTeamMembers();
    let visibleRoles = {};
    visibleMembers.forEach(function(member) {
        if (teamRoles[member]) visibleRoles[member] = teamRoles[member];
    });
    let backup = {
        version: 1,
        exportedAt: new Date().toISOString(),
        tasks: getVisibleTasks(),
        teamMembers: visibleMembers,
        teamRoles: visibleRoles
    };
    let link = document.createElement("a");
    link.download = "task-manager-backup-" + getToday() + ".json";
    try {
        let blob = new Blob([JSON.stringify(backup, null, 2)], {
            type: "application/json"
        });
        let url = URL.createObjectURL(blob);
        link.href = url;
        link.addEventListener("click", function() {
            setTimeout(function() { URL.revokeObjectURL(url); }, 1000);
        }, { once: true });
    } catch (error) {
        link.href = "data:application/json;charset=utf-8," +
            encodeURIComponent(JSON.stringify(backup, null, 2));
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}


function exportTasks() {
    let visibleTasks = getVisibleTasks();
    if (visibleTasks.length === 0) {
        alert("There are no tasks to export");
        return;
    }

    let csvRows = [
        ["Title", "Description", "Category", "Tags", "Estimated Hours", "Due Date", "Priority", "Status", "Assigned To", "Subtasks"]
    ];

    visibleTasks.forEach(function(task) {
        csvRows.push([
            task.title,
            task.description || "",
            task.category || "",
            (task.tags || []).join(", "),
            task.estimate || 0,
            task.date || "",
            task.priority,
            task.status,
            task.assignee || "",
            (task.subtasks || []).map(function(subtask) {
                return (subtask.completed ? "[x] " : "[ ] ") + subtask.text;
            }).join("; ")
        ]);
    });

    let csv = csvRows.map(function(row) {
        return row.map(function(value) {
            return '"' + String(value).replace(/"/g, '""') + '"';
        }).join(",");
    }).join("\r\n");

    let blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    let url = URL.createObjectURL(blob);
    let link = document.createElement("a");
    link.href = url;
    link.download = "team-tasks-" + getToday() + ".csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

function clearCompletedTasks() {
    if (!currentAccount || currentAccount.role !== "teamLeader") return;
    let completedTasks = getVisibleTasks().filter(function(task) {
        return task.status === "Completed";
    });
    let completedCount = completedTasks.length;

    if (completedCount === 0) {
        alert("No completed tasks to clear");
        return;
    }

    if (confirm("Clear " + completedCount + " completed task(s)?")) {
        let completedSet = new Set(completedTasks);
        tasks = tasks.filter(function(task) {
            return !completedSet.has(task);
        });
        saveTasks();
        displayTasks();
    }
}

function filterByMember(index) {
    if (!currentAccount || currentAccount.role !== "teamLeader") return;
    let member = teamMembers[index];
    if (!member || memberLeaders[member] !== currentAccount.displayName) return;
    selectedMemberFilter = member;
    document.getElementById("statusFilter").value = "All";
    document.getElementById("priorityFilter").value = "All";
    document.getElementById("dueFilter").value = "All";
    searchTasks();
    document.getElementById("taskContainer").scrollIntoView({
        behavior: "smooth",
        block: "start"
    });
}

function toggleTheme() {
    document.body.classList.toggle("dark-mode");
    let isDark = document.body.classList.contains("dark-mode");
    localStorage.setItem("theme", isDark ? "dark" : "light");
    document.getElementById("themeToggle").innerText =
        isDark ? "Light Mode" : "Dark Mode";
}

function setTeamMessage(message) {
    document.getElementById("teamMessage").textContent = message;
}

function updateAuthUI() {
    if (!currentAccount) {
        window.location.replace("index.html");
        return;
    }
    if (currentAccount.role === "admin") {
        window.location.replace("admin.html");
        return;
    }
    if (currentAccount.role === "teamMember") {
        window.location.replace("team-member.html");
        return;
    }
    if (currentAccount.role !== "teamLeader") {
        TaskAuth.clearSession();
        window.location.replace("index.html");
        return;
    }

    document.getElementById("sessionBar").style.display = "flex";
    document.getElementById("sessionName").textContent =
        currentAccount.displayName + " (Team Leader)";

    document.getElementById("teamManagementSection").style.display = "block";
    document.getElementById("memberTeamSection").style.display = "block";
    document.getElementById("memberForm").style.display = "flex";
    document.getElementById("addTaskButton").style.display = "";
    document.getElementById("taskForm").style.display = "none";
    document.getElementById("backupButton").style.display = "";
    document.getElementById("clearCompletedButton").style.display = "";
    displayMembers();
    updateWorkload();
    displayTasks();
}

function logout() {
    TaskAuth.clearSession();
    window.location.replace("index.html");
}

function getVisibleTeamMembers() {
    if (!currentAccount) return [];
    if (currentAccount.role === "teamLeader") {
        return teamMembers.filter(function(member) {
            return memberLeaders[member] === currentAccount.displayName;
        });
    }
    if (currentAccount.role === "teamMember") {
        return teamMembers.filter(function(member) {
            return member === currentAccount.displayName;
        });
    }
    return [];
}

async function addMember(event) {
    event.preventDefault();
    if (!currentAccount || currentAccount.role !== "teamLeader") {
        setTeamMessage("Only a Team Leader can create Team Member accounts.");
        return;
    }

    let name = document.getElementById("memberName").value.trim();
    let role = document.getElementById("memberRole").value.trim();
    let username = document.getElementById("memberUsername").value.trim();
    let password = document.getElementById("memberPassword").value;
    let teamLeaderName = currentAccount.displayName;
    let teamLeaderUsername = currentAccount.username;
    if (!name) {
        setTeamMessage("Enter the Team Member name.");
        return;
    }

    let existingName = teamMembers.find(function(member) {
        return member.toLowerCase() === name.toLowerCase();
    });
    if (TaskAuth.getAccounts().some(function(account) {
        return account.role === "teamMember" &&
            account.displayName.toLowerCase() === name.toLowerCase();
    })) {
        setTeamMessage("A Team Member account with this name already exists.");
        return;
    }
    if (existingName && memberLeaders[existingName] &&
        memberLeaders[existingName] !== teamLeaderName) {
        setTeamMessage("This Team Member belongs to another Team Leader.");
        return;
    }

    name = existingName || name;
    try {
        await TaskAuth.createAccount({
            displayName: name,
            username: username,
            password: password,
            role: "teamMember",
            teamLeader: teamLeaderUsername
        });
        if (!existingName) teamMembers.push(name);
        memberLeaders[name] = teamLeaderName;
        if (role) teamRoles[name] = role;
        localStorage.setItem("teamMembers", JSON.stringify(teamMembers));
        localStorage.setItem("memberLeaders", JSON.stringify(memberLeaders));
        localStorage.setItem("teamRoles", JSON.stringify(teamRoles));
        document.getElementById("memberForm").reset();
        setTeamMessage("Team Member account created.");
        displayMembers();
        updateWorkload();
        updateAssigneeOptions();
        displayTasks();
    } catch (error) {
        setTeamMessage(error.message);
    }
}

function displayMembers() {
    let container = document.getElementById("memberList");
    container.innerHTML = "";
    let visibleMembers = getVisibleTeamMembers();

    if (visibleMembers.length === 0) {
        container.innerHTML = "<p>No team members yet</p>";
        return;
    }

    visibleMembers.forEach(function(member) {
        let role = teamRoles[member];
        container.innerHTML += `
            <div class="member-card">
                <div class="member-details">
                    <strong>${escapeHtml(member)}</strong>
                    ${role ? `<span class="member-role">${escapeHtml(role)}</span>` : ""}
                </div>
                ${currentAccount && currentAccount.role === "teamLeader"
                    ? `<button type="button" onclick="deleteMember(${teamMembers.indexOf(member)})">Delete</button>`
                    : ""}
            </div>
        `;
    });
}

function deleteMember(index) {
    let member = teamMembers[index];
    if (!currentAccount || currentAccount.role !== "teamLeader" ||
        memberLeaders[member] !== currentAccount.displayName) {
        setTeamMessage("You can only remove members from your own team.");
        return;
    }
    if (confirm("Delete this team member? Assigned tasks will become unassigned.")) {
        teamMembers.splice(index, 1);
        delete teamRoles[member];
        delete memberLeaders[member];
        let account = TaskAuth.getAccounts().find(function(item) {
            return item.role === "teamMember" &&
                item.displayName.toLowerCase() === member.toLowerCase();
        });
        if (account) TaskAuth.removeAccount(account.username);
        tasks.forEach(function(task) {
            if (task.assignee === member) task.assignee = "";
        });
        localStorage.setItem("teamMembers", JSON.stringify(teamMembers));
        localStorage.setItem("memberLeaders", JSON.stringify(memberLeaders));
        localStorage.setItem("teamRoles", JSON.stringify(teamRoles));
        saveTasks();
        displayMembers();
        updateWorkload();
        displayTasks();
    }
}

function updateAssigneeOptions() {
    let selectedTaskAssignee = document.getElementById("taskAssignee").value;
    let visibleMembers = getVisibleTeamMembers();
    let options = '<option value="">Unassigned</option>';
    visibleMembers.forEach(function(member) {
        options += `<option value="${escapeHtml(member)}">${escapeHtml(member)}</option>`;
    });
    document.getElementById("taskAssignee").innerHTML = options;
    document.getElementById("taskAssignee").value =
        visibleMembers.includes(selectedTaskAssignee) ? selectedTaskAssignee : "";
}

function updateWorkload() {
    let container = document.getElementById("workloadList");
    let visibleMembers = getVisibleTeamMembers();
    if (!visibleMembers.length) {
        container.innerHTML = "<h3>Team Workload</h3><p>No team members yet</p>";
        return;
    }

    let workload = visibleMembers.map(function(member) {
        let memberTasks = getVisibleTasks().filter(function(task) { return task.assignee === member; });
        let active = memberTasks.filter(function(task) {
            return task.status !== "Completed";
        }).length;
        let completed = memberTasks.filter(function(task) {
            return task.status === "Completed";
        }).length;
        let overdue = memberTasks.filter(function(task) {
            return checkOverdue(task);
        }).length;
        let inProgress = memberTasks.filter(function(task) {
            return task.status === "In Progress";
        }).length;
        let remainingHours = memberTasks
            .filter(function(task) { return task.status !== "Completed"; })
            .reduce(function(total, task) { return total + (Number(task.estimate) || 0); }, 0);
        return { member, active, completed, overdue, inProgress, remainingHours };
    });

    let totalActive = workload.reduce(function(total, item) {
        return total + item.active;
    }, 0);

    let html = `<h3>Team Workload (${totalActive} active)</h3>`;
    workload.forEach(function(item) {
        let total = item.active + item.completed;
        let completionPercent = total ? Math.round((item.completed / total) * 100) : 0;
        let activePercent = total ? (item.active / total) * 100 : 0;
        let completedPercent = total ? (item.completed / total) * 100 : 0;
        let role = teamRoles[item.member];
        let hours = Number.isInteger(item.remainingHours)
            ? item.remainingHours + "h"
            : item.remainingHours.toFixed(1) + "h";
        html += `
            <div class="workload-row">
                <button type="button" class="workload-member"
                    onclick="filterByMember(${teamMembers.indexOf(item.member)})"
                    title="Show tasks assigned to ${escapeHtml(item.member)}">
                    ${escapeHtml(item.member)}
                    ${role ? `<span>${escapeHtml(role)}</span>` : "<span>Team Member</span>"}
                </button>
                <div class="workload-bar active" title="${completionPercent}% completed">
                    <div class="workload-completed" style="width:${completedPercent}%"></div>
                    ${item.active ? `<div class="workload-active ${item.overdue ? "overload" : ""}" style="width:${activePercent}%"></div>` : ""}
                </div>
                <div class="workload-stats">
                    <strong>${item.active} active / ${item.completed} done</strong>
                    ${completionPercent}% complete | ${item.inProgress} in progress | ${item.overdue} overdue | ${hours}
                </div>
            </div>
        `;
    });
    container.innerHTML = html;
}

let savedTheme = localStorage.getItem("theme");
if (savedTheme === "dark") {
    document.body.classList.add("dark-mode");
    document.getElementById("themeToggle").innerText = "Light Mode";
}

document.getElementById("memberForm").addEventListener("submit", addMember);
document.getElementById("taskContainer").addEventListener("keydown", function(event) {
    if (event.key !== "Enter") return;
    let input = event.target.closest(".comment-form input");
    if (!input) return;
    event.preventDefault();
    let taskIndex = Number(input.id.replace("comment-", ""));
    if (Number.isInteger(taskIndex)) addComment(taskIndex);
});
document.getElementById("taskFormElement").addEventListener("submit", function(event) {
    event.preventDefault();
    addTask();
});

if (!currentAccount) TaskAuth.clearSession();
displayMembers();
updateAssigneeOptions();
displayTasks();
updateAuthUI();