let memberAccount = TaskAuth.getCurrentAccount();
let memberTasks = loadMemberTasks();

function loadMemberTasks() {
    try {
        let savedTasks = JSON.parse(localStorage.getItem("tasks"));
        return Array.isArray(savedTasks) ? savedTasks.filter(function(task) {
            return task && typeof task.title === "string";
        }).map(function(task) {
            let normalized = Object.assign({
                description: "",
                date: "",
                category: "",
                tags: [],
                estimate: 0,
                priority: "Low",
                status: "Pending",
                assignee: "",
                subtasks: [],
                comments: [],
                recurrence: "None",
                createdAt: 0
            }, task);
            normalized.subtasks = Array.isArray(normalized.subtasks)
                ? normalized.subtasks.map(function(subtask) {
                    return typeof subtask === "string"
                        ? { text: subtask, completed: false }
                        : { text: String(subtask.text || ""), completed: Boolean(subtask.completed) };
                }).filter(function(subtask) { return subtask.text; })
                : [];
            normalized.comments = Array.isArray(normalized.comments)
                ? normalized.comments.filter(function(comment) {
                    return comment && typeof comment.text === "string";
                })
                : [];
            return normalized;
        }) : [];
    } catch (error) {
        console.error("Unable to read saved tasks.", error);
        return [];
    }
}

function saveMemberTasks() {
    localStorage.setItem("tasks", JSON.stringify(memberTasks));
}

function escapeMemberHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function getMyTasks() {
    if (!memberAccount || memberAccount.role !== "teamMember") return [];
    return memberTasks.map(function(task, index) {
        return { task: task, index: index };
    }).filter(function(entry) {
        return isAssignedToMember(entry.task);
    });
}

function isAssignedToMember(task) {
    if (!memberAccount || task.assignee !== memberAccount.displayName) return false;
    return !task.teamLeader ||
        (memberAccount.teamLeader && task.teamLeader === memberAccount.teamLeader);
}

function getFilteredMyTasks() {
    let search = document.getElementById("memberSearchInput").value.trim().toLowerCase();
    let status = document.getElementById("memberStatusFilter").value;
    let sort = document.getElementById("memberSortTasks").value;
    let entries = getMyTasks().filter(function(entry) {
        let task = entry.task;
        let content = [
            task.title,
            task.description,
            task.category,
            (task.tags || []).join(" ")
        ].join(" ").toLowerCase();
        return content.includes(search) && (status === "All" || task.status === status);
    });

    return entries.sort(function(a, b) {
        if (sort === "date") {
            if (!a.task.date) return 1;
            if (!b.task.date) return -1;
            return new Date(a.task.date) - new Date(b.task.date);
        }
        if (sort === "priority") {
            let priorityOrder = { High: 1, Medium: 2, Low: 3 };
            return priorityOrder[a.task.priority] - priorityOrder[b.task.priority];
        }
        if (sort === "recent") {
            return (Number(b.task.createdAt) || 0) - (Number(a.task.createdAt) || 0);
        }
        return 0;
    });
}

function getMemberToday() {
    let today = new Date();
    let offset = today.getTimezoneOffset();
    return new Date(today.getTime() - offset * 60000).toISOString().split("T")[0];
}

function isMemberTaskOverdue(task) {
    return Boolean(task.date) && task.date < getMemberToday() && task.status !== "Completed";
}

function updateMemberOverview() {
    let tasks = getMyTasks().map(function(entry) { return entry.task; });
    let completed = tasks.filter(function(task) { return task.status === "Completed"; }).length;
    document.getElementById("memberTotal").textContent = tasks.length;
    document.getElementById("memberPending").textContent =
        tasks.filter(function(task) { return task.status === "Pending"; }).length;
    document.getElementById("memberProgress").textContent =
        tasks.filter(function(task) { return task.status === "In Progress"; }).length;
    document.getElementById("memberCompleted").textContent = completed;
    document.getElementById("memberOverdue").textContent =
        tasks.filter(isMemberTaskOverdue).length;
    let percentage = tasks.length ? Math.round((completed / tasks.length) * 100) : 0;
    document.getElementById("memberProgressFill").style.width = percentage + "%";
    document.getElementById("memberProgressText").textContent = percentage + "% Completed";
}

function renderMemberTasks() {
    updateMemberOverview();
    let container = document.getElementById("memberTaskContainer");
    let entries = getFilteredMyTasks();
    if (!entries.length) {
        container.innerHTML = getMyTasks().length
            ? "<p>No tasks match these filters.</p>"
            : "<p>No tasks assigned yet.</p>";
        return;
    }

    container.innerHTML = entries.map(function(entry) {
        let task = entry.task;
        let index = entry.index;
        let subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
        let comments = Array.isArray(task.comments) ? task.comments : [];
        let completedSubtasks = subtasks.filter(function(subtask) {
            return subtask.completed;
        }).length;
        let tags = Array.isArray(task.tags) ? task.tags : [];
        let subtaskHtml = subtasks.length ? `
            <div class="subtask-section">
                ${subtasks.map(function(subtask, subtaskIndex) {
                    return `
                        <label>
                            <input type="checkbox" ${subtask.completed ? "checked" : ""}
                                onchange="toggleMemberSubtask(${index}, ${subtaskIndex})">
                            ${escapeMemberHtml(typeof subtask === "string" ? subtask : subtask.text)}
                        </label>
                    `;
                }).join("")}
                <div class="subtask-progress">${completedSubtasks}/${subtasks.length} subtasks complete</div>
            </div>
        ` : "";
        let commentHtml = `
            <div class="comment-section">
                <strong>Comments (${comments.length})</strong>
                <div class="comment-list">
                    ${comments.length ? comments.map(function(comment) {
                        let author = comment.author ? escapeMemberHtml(comment.author) + ": " : "";
                        return `<div class="comment-item">
                            ${author}${escapeMemberHtml(comment.text)}
                            <time>${escapeMemberHtml(comment.createdAt || "")}</time>
                        </div>`;
                    }).join("") : "<p>No comments yet</p>"}
                </div>
                <div class="comment-form">
                    <input type="text" id="memberComment-${index}"
                        placeholder="Add a comment..." aria-label="Add a comment">
                    <button type="button" onclick="addMemberComment(${index})">Add</button>
                </div>
            </div>
        `;
        let tagHtml = tags.length
            ? `<div class="tag-list">${tags.map(function(tag) {
                return `<span class="tag-badge">#${escapeMemberHtml(tag)}</span>`;
            }).join("")}</div>`
            : "";
        let statusClass = String(task.status).toLowerCase().replace(" ", "-");

        return `
            <article class="task-card">
                <h3>${escapeMemberHtml(task.title)}</h3>
                <p>${escapeMemberHtml(task.description || "No description")}</p>
                <p>Due Date: ${task.date ? escapeMemberHtml(task.date) : "Not set"}</p>
                ${task.recurrence && task.recurrence !== "None"
                    ? `<p>Repeats: ${escapeMemberHtml(task.recurrence)}</p>` : ""}
                ${isMemberTaskOverdue(task) ? '<p class="overdue">Overdue Task!</p>' : ""}
                <div class="task-meta">
                    <span class="priority ${escapeMemberHtml(String(task.priority).toLowerCase())}">
                        ${escapeMemberHtml(task.priority)} Priority
                    </span>
                    <span class="category-badge">${escapeMemberHtml(task.category || "Uncategorized")}</span>
                    <span class="status-badge ${statusClass}">${escapeMemberHtml(task.status)}</span>
                    ${Number(task.estimate) > 0
                        ? `<span class="estimate-badge">${Number(task.estimate)}h estimated</span>` : ""}
                </div>
                ${tagHtml}
                ${subtaskHtml}
                ${commentHtml}
                <label for="memberStatus-${index}">Update status</label>
                <select id="memberStatus-${index}" onchange="updateMemberTaskStatus(${index}, this.value)">
                    <option value="Pending" ${task.status === "Pending" ? "selected" : ""}>Pending</option>
                    <option value="In Progress" ${task.status === "In Progress" ? "selected" : ""}>In Progress</option>
                    <option value="Completed" ${task.status === "Completed" ? "selected" : ""}>Completed</option>
                </select>
            </article>
        `;
    }).join("");
}

function getOwnedMemberTask(index) {
    let task = memberTasks[index];
    return task && isAssignedToMember(task) ? task : null;
}

function updateMemberTaskStatus(index, status) {
    let task = getOwnedMemberTask(index);
    if (!task || !["Pending", "In Progress", "Completed"].includes(status)) return;
    let wasIncomplete = task.status !== "Completed";
    task.status = status;
    if (status === "Completed" && wasIncomplete &&
        task.recurrence && task.recurrence !== "None") {
        createMemberRecurringTask(task);
    }
    saveMemberTasks();
    renderMemberTasks();
}

function createMemberRecurringTask(task) {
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
        return Object.assign({}, subtask, { completed: false });
    });
    memberTasks.push(copy);
}

function toggleMemberSubtask(taskIndex, subtaskIndex) {
    let task = getOwnedMemberTask(taskIndex);
    let subtask = task && task.subtasks && task.subtasks[subtaskIndex];
    if (!subtask || typeof subtask === "string") return;
    subtask.completed = !subtask.completed;
    saveMemberTasks();
    renderMemberTasks();
}

function addMemberComment(index) {
    let task = getOwnedMemberTask(index);
    let input = document.getElementById("memberComment-" + index);
    if (!task || !input) return;
    let text = input.value.trim();
    if (!text) return;
    if (!Array.isArray(task.comments)) task.comments = [];
    task.comments.push({
        text: text,
        author: memberAccount.displayName,
        createdAt: new Date().toLocaleString()
    });
    saveMemberTasks();
    renderMemberTasks();
}

function clearMemberFilters() {
    document.getElementById("memberSearchInput").value = "";
    document.getElementById("memberStatusFilter").value = "All";
    document.getElementById("memberSortTasks").value = "default";
    renderMemberTasks();
}

function logoutMember() {
    TaskAuth.clearSession();
    window.location.replace("index.html");
}

function pageForMemberRole(role) {
    if (role === "admin") return "admin.html";
    if (role === "teamLeader") return "team-leader.html";
    return "index.html";
}

if (!memberAccount || memberAccount.role !== "teamMember") {
    let destination = memberAccount
        ? pageForMemberRole(memberAccount.role)
        : "index.html";
    window.location.replace(destination);
} else {
    document.getElementById("memberNameDisplay").textContent =
        memberAccount.displayName + " (Team Member)";
    document.getElementById("memberSearchInput").addEventListener("input", renderMemberTasks);
    document.getElementById("memberStatusFilter").addEventListener("change", renderMemberTasks);
    document.getElementById("memberSortTasks").addEventListener("change", renderMemberTasks);
    renderMemberTasks();
}

window.addEventListener("storage", function(event) {
    if (event.key === "tasks" && memberAccount && memberAccount.role === "teamMember") {
        memberTasks = loadMemberTasks();
        renderMemberTasks();
    }
});
