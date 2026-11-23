
let currentUser = null;
let subjects = [];
let studySessions = [];

let timerInterval = null;
let timerStatus = "stopped";
let timerType = "countup";
let elapsedSeconds = 0;
let remainingSeconds = 0;
let totalDurationSeconds = 0;
let selectedSubject = "";
let sessionStartTime = null;
let runStartedAt = null;
let elapsedAtStart = 0;

const timerCircumference = 2 * Math.PI * 100;

const getElement = id => document.getElementById(id);

const authScreen = getElement("authScreen");
const appContainer = getElement("appContainer");
const loginForm = getElement("loginForm");
const registerForm = getElement("registerForm");
const authMessage = getElement("authMessage");

const loginEmail = getElement("loginEmail");
const loginPassword = getElement("loginPassword");
const registerName = getElement("registerName");
const registerEmail = getElement("registerEmail");
const registerPassword = getElement("registerPassword");

const showRegisterButton = getElement("showRegisterButton");
const showLoginButton = getElement("showLoginButton");
const logoutButton = getElement("logoutButton");

const timerPreset = getElement("timerPreset");
const customDurationGroup = getElement("customDurationGroup");
const customMinutes = getElement("customMinutes");
const timerSubject = getElement("timerSubject");
const timerDisplay = getElement("timerDisplay");
const timerStatusText = getElement("timerStatus");
const timerProgressRing = getElement("timerProgressRing");

const startButton = getElement("startButton");
const pauseButton = getElement("pauseButton");
const saveSessionButton = getElement("saveSessionButton");
const resetButton = getElement("resetButton");
const timerMessage = getElement("timerMessage");

const subjectForm = getElement("subjectForm");
const subjectNameInput = getElement("subjectName");
const subjectGoalInput = getElement("subjectGoal");
const subjectInitialHoursInput = getElement("subjectInitialHours");
const subjectExamDateInput = getElement("subjectExamDate");
const subjectNotesInput = getElement("subjectNotes");

const subjectList = getElement("subjectList");
const allSubjectsList = getElement("allSubjectsList");
const subjectsCount = getElement("subjectsCount");
const message = getElement("message");
const showAddSubjectButton = getElement("showAddSubjectButton");

function showAuthMessage(text) {
    if (authMessage) {
        authMessage.textContent = text;
    }
}

function getStoredUsers() {
    try {
        const users = JSON.parse(
            localStorage.getItem("studySpaceUsers") || "[]"
        );

        return Array.isArray(users) ? users : [];
    } catch (error) {
        return [];
    }
}

function saveStoredUsers(users) {
    localStorage.setItem("studySpaceUsers", JSON.stringify(users));
}

function getUserDataKey(userId) {
    return `studySpaceData_${userId}`;
}

function loadUserData(user) {
    const key = getUserDataKey(user.uid);

    try {
        const data = JSON.parse(localStorage.getItem(key) || "{}");

        subjects = Array.isArray(data.subjects)
            ? data.subjects.map(normalizeSubject)
            : [];

        studySessions = Array.isArray(data.studySessions)
            ? data.studySessions.filter(isValidSession)
            : [];
    } catch (error) {
        console.error("Could not load user data:", error);
        subjects = [];
        studySessions = [];
    }
}

function saveUserData() {
    if (!currentUser) return;

    const data = {
        subjects,
        studySessions
    };

    try {
        localStorage.setItem(
            getUserDataKey(currentUser.uid),
            JSON.stringify(data)
        );
    } catch (error) {
        console.error("Could not save user data:", error);
        alert("Could not save your data. Your browser storage may be full.");
    }
}

function saveSubjects() {
    saveUserData();
}

function saveSessions() {
    saveUserData();
}

function showApp(user) {
    currentUser = user;

    loadUserData(user);

    if (authScreen) authScreen.hidden = true;
    if (appContainer) appContainer.hidden = false;

    const profileName = getElement("profileName");
    const profileEmail = getElement("profileEmail");

    if (profileName) {
        profileName.textContent = user.displayName || "Student";
    }

    if (profileEmail) {
        profileEmail.textContent = user.email || "";
    }

    if (loginForm) loginForm.reset();
    if (registerForm) registerForm.reset();

    showAuthMessage("");
    initializeStudySpace();
}

function showLoginScreen() {
    currentUser = null;
    subjects = [];
    studySessions = [];

    if (appContainer) appContainer.hidden = true;
    if (authScreen) authScreen.hidden = false;

    if (loginForm) loginForm.hidden = false;
    if (registerForm) registerForm.hidden = true;

    if (loginForm) loginForm.reset();
    if (registerForm) registerForm.reset();

    showAuthMessage("");
}

if (showRegisterButton) {
    showRegisterButton.addEventListener("click", () => {
        loginForm.hidden = true;
        registerForm.hidden = false;
        showAuthMessage("");
    });
}

if (showLoginButton) {
    showLoginButton.addEventListener("click", () => {
        registerForm.hidden = true;
        loginForm.hidden = false;
        showAuthMessage("");
    });
}

if (registerForm) {
    registerForm.addEventListener("submit", event => {
        event.preventDefault();
        showAuthMessage("");

        const name = registerName.value.trim();
        const email = registerEmail.value.trim().toLowerCase();
        const password = registerPassword.value;

        if (!name || !email || !password) {
            showAuthMessage("Please complete all fields.");
            return;
        }

        if (password.length < 6) {
            showAuthMessage("Password must be at least 6 characters.");
            return;
        }

        const users = getStoredUsers();

        if (users.some(user => user.email === email)) {
            showAuthMessage("This email is already registered.");
            return;
        }

        const newUser = {
            uid: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
            displayName: name,
            email,
            password
        };

        users.push(newUser);

        try {
            saveStoredUsers(users);

            showApp({
                uid: newUser.uid,
                displayName: newUser.displayName,
                email: newUser.email
            });
        } catch (error) {
            console.error("Registration error:", error);
            showAuthMessage("Could not create your account. Please try again.");
        }
    });
}

if (loginForm) {
    loginForm.addEventListener("submit", event => {
        event.preventDefault();
        showAuthMessage("");

        const email = loginEmail.value.trim().toLowerCase();
        const password = loginPassword.value;

        const users = getStoredUsers();

        const user = users.find(item =>
            item.email === email && item.password === password
        );

        if (!user) {
            showAuthMessage("Email or password is incorrect.");
            return;
        }

        showApp({
            uid: user.uid,
            displayName: user.displayName,
            email: user.email
        });
    });
}

if (logoutButton) {
    logoutButton.addEventListener("click", () => {
        if (timerStatus !== "stopped" || elapsedSeconds > 0) {
            const confirmed = confirm(
                "You have an unsaved timer. Are you sure you want to log out?"
            );

            if (!confirmed) return;
        }

        clearInterval(timerInterval);
        timerInterval = null;

        timerStatus = "stopped";
        elapsedSeconds = 0;
        remainingSeconds = 0;
        totalDurationSeconds = 0;
        selectedSubject = "";
        sessionStartTime = null;
        runStartedAt = null;
        elapsedAtStart = 0;

        showLoginScreen();
    });
}

function normalizeSubject(subject) {
    return {
        ...subject,
        goalHours: Number(subject.goalHours) > 0
            ? Number(subject.goalHours)
            : 40,
        initialHours: Math.max(Number(subject.initialHours) || 0, 0),
        examDate: subject.examDate || "",
        notes: subject.notes || ""
    };
}

function isValidSession(session) {
    return session &&
        session.id &&
        session.endTime &&
        Number.isFinite(Number(session.durationMs)) &&
        Number(session.durationMs) > 0;
}

function setText(id, value) {
    const element = getElement(id);

    if (element) {
        element.textContent = value;
    }
}

function formatTimerTime(totalSeconds) {
    totalSeconds = Math.max(0, Math.floor(totalSeconds));

    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
        return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
    }

    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatReadableTime(milliseconds) {
    const totalMinutes = Math.floor(
        Math.max(0, Number(milliseconds) || 0) / 60000
    );

    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;

    return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

function getLocalDateKey(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}

function getSessionDate(session) {
    const date = new Date(session.endTime);
    return Number.isNaN(date.getTime()) ? null : date;
}

function getSessionDuration(session) {
    return Math.max(0, Number(session.durationMs) || 0);
}

function getSessionsForDate(date) {
    const dateKey = getLocalDateKey(date);

    return studySessions.filter(session => {
        const sessionDate = getSessionDate(session);

        return sessionDate &&
            getLocalDateKey(sessionDate) === dateKey;
    }).sort((a, b) =>
        new Date(b.endTime) - new Date(a.endTime)
    );
}


const sidebar = document.querySelector(".sidebar");
const sidebarToggle = getElement("sidebarToggle");
const mobileMenuButton = getElement("mobileMenuButton");
const sidebarOverlay = getElement("sidebarOverlay");

function isMobileView() {
    return window.innerWidth <= 900;
}

function setSidebarCollapsed(collapsed) {
    if (!sidebar) return;

    sidebar.classList.toggle("collapsed", collapsed);

    localStorage.setItem(
        "studySpaceSidebarCollapsed",
        String(collapsed)
    );

    if (sidebarToggle) {
        sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
        sidebarToggle.setAttribute(
            "aria-label",
            collapsed ? "Expand sidebar" : "Collapse sidebar"
        );

        sidebarToggle.title =
            collapsed ? "Expand sidebar" : "Collapse sidebar";

        const icon = sidebarToggle.querySelector("i");

        if (icon) {
            icon.className = collapsed
                ? "fas fa-chevron-right"
                : "fas fa-chevron-left";
        }
    }
}

function openMobileSidebar() {
    if (!sidebar || !isMobileView()) return;

    sidebar.classList.add("mobile-open");

    if (sidebarOverlay) {
        sidebarOverlay.classList.add("active");
    }

    if (mobileMenuButton) {
        mobileMenuButton.setAttribute("aria-expanded", "true");
    }
}

function closeMobileSidebar() {
    if (!sidebar) return;

    sidebar.classList.remove("mobile-open");

    if (sidebarOverlay) {
        sidebarOverlay.classList.remove("active");
    }

    if (mobileMenuButton) {
        mobileMenuButton.setAttribute("aria-expanded", "false");
    }
}

function initializeSidebar() {
    if (!sidebar) return;

    const savedState =
        localStorage.getItem("studySpaceSidebarCollapsed");

    setSidebarCollapsed(savedState === "true");

    if (sidebarToggle) {
        sidebarToggle.addEventListener("click", () => {
            if (isMobileView()) {
                closeMobileSidebar();
                return;
            }

            setSidebarCollapsed(
                !sidebar.classList.contains("collapsed")
            );
        });
    }

    if (mobileMenuButton) {
        mobileMenuButton.addEventListener("click", () => {
            if (sidebar.classList.contains("mobile-open")) {
                closeMobileSidebar();
            } else {
                openMobileSidebar();
            }
        });
    }

    if (sidebarOverlay) {
        sidebarOverlay.addEventListener("click", closeMobileSidebar);
    }

    document.addEventListener("keydown", event => {
        if (event.key === "Escape") {
            closeMobileSidebar();
        }
    });

    window.addEventListener("resize", () => {
        if (!isMobileView()) {
            closeMobileSidebar();
        }
    });
}

function showPage(pageId) {
    document.querySelectorAll(".page").forEach(page => {
        page.classList.toggle("active", page.id === pageId);
    });

    document.querySelectorAll(".nav-button").forEach(button => {
        button.classList.toggle(
            "active",
            button.dataset.page === pageId
        );
    });

    const names = {
        timer: "Study Timer",
        subjects: "My Subjects",
        history: "Study History",
        weekly: "Weekly Summary",
        calendar: "Calendar",
        settings: "Settings"
    };

    setText("currentPageName", names[pageId] || "StudySpace");

    if (pageId === "calendar") {
        displayCalendar();
    }

    if (isMobileView()) {
        closeMobileSidebar();
    }
}

document.querySelectorAll(".nav-button").forEach(button => {
    button.addEventListener("click", () => {
        showPage(button.dataset.page);
    });
});


function getSubjectStudyTime(subjectId) {
    const subject = subjects.find(item => item.id === subjectId);

    const previousHours = subject
        ? Number(subject.initialHours) || 0
        : 0;

    const trackedTime = studySessions
        .filter(session => session.subjectId === subjectId)
        .reduce((total, session) =>
            total + getSessionDuration(session), 0
        );

    return previousHours * 60 * 60 * 1000 + trackedTime;
}

function getExamCountdown(examDate) {
    if (!examDate) return "No exam date set";

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const exam = new Date(`${examDate}T00:00:00`);

    if (Number.isNaN(exam.getTime())) return "Invalid exam date";

    const difference = Math.round((exam - today) / 86400000);

    if (difference < 0) return "Exam date has passed";
    if (difference === 0) return "Exam is today!";

    return `${difference} days until exam`;
}

function displaySubjects() {
    if (!timerSubject || !subjectList || !allSubjectsList) return;

    const previousSelection = timerSubject.value;

    timerSubject.innerHTML =
        '<option value="">Choose a subject</option>';

    subjects.forEach(subject => {
        const option = document.createElement("option");
        option.value = subject.id;
        option.textContent = subject.name;
        timerSubject.appendChild(option);
    });

    if (subjects.some(subject => subject.id === previousSelection)) {
        timerSubject.value = previousSelection;
    }

    subjectList.innerHTML = "";
    allSubjectsList.innerHTML = "";

    if (subjects.length === 0) {
        subjectList.innerHTML =
            '<p class="empty-message">No subjects added yet. Click Add Subject to get started.</p>';

        allSubjectsList.innerHTML =
            '<p class="empty-message">No subjects added yet.</p>';
    }

    subjects.forEach(subject => {
        const studyTime = getSubjectStudyTime(subject.id);
        const goalTime = subject.goalHours * 3600000;

        const percentage = goalTime > 0
            ? Math.min(Math.round(studyTime / goalTime * 100), 100)
            : 0;

        const remainingTime = Math.max(goalTime - studyTime, 0);

        const item = document.createElement("div");
        item.className = "subject-item";

        const details = document.createElement("div");
        details.className = "subject-details";
        details.style.flex = "1";

        const title = document.createElement("h4");
        title.textContent = subject.name;

        const studyInfo = document.createElement("p");
        studyInfo.textContent =
            `${formatReadableTime(studyTime)} studied / ${subject.goalHours}h goal`;

        const progress = document.createElement("div");
        progress.className = "subject-progress";

        const progressInfo = document.createElement("div");
        progressInfo.className = "subject-progress-info";

        const percentageText = document.createElement("span");
        percentageText.textContent = `${percentage}% completed`;

        const remainingText = document.createElement("span");
        remainingText.textContent = remainingTime > 0
            ? `${formatReadableTime(remainingTime)} left`
            : "Goal completed";

        progressInfo.append(percentageText, remainingText);

        const progressBar = document.createElement("div");
        progressBar.className = "subject-progress-bar";

        const progressFill = document.createElement("div");
        progressFill.className = "subject-progress-fill";
        progressFill.style.width = `${percentage}%`;

        progressBar.appendChild(progressFill);
        progress.append(progressInfo, progressBar);

        const extra = document.createElement("div");
        extra.className = "subject-extra";

        const exam = document.createElement("p");
        exam.textContent = getExamCountdown(subject.examDate);
        extra.appendChild(exam);

        if (subject.notes) {
            const notes = document.createElement("p");
            notes.textContent = `Notes: ${subject.notes}`;
            extra.appendChild(notes);
        }

        details.append(title, studyInfo, progress, extra);

        const deleteButton = document.createElement("button");
        deleteButton.className = "delete-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteSubject(subject.id);
        });

        item.append(details, deleteButton);
        allSubjectsList.appendChild(item);

        const quickItem = document.createElement("div");
        quickItem.className = "subject-item";

        const quickDetails = document.createElement("div");
        quickDetails.className = "subject-details";

        const quickTitle = document.createElement("h4");
        quickTitle.textContent = subject.name;

        const quickTime = document.createElement("p");
        quickTime.textContent =
            `${formatReadableTime(studyTime)} / ${subject.goalHours}h goal`;

        quickDetails.append(quickTitle, quickTime);
        quickItem.appendChild(quickDetails);
        subjectList.appendChild(quickItem);
    });

    if (subjectsCount) {
        subjectsCount.textContent =
            `${subjects.length} ${subjects.length === 1 ? "subject" : "subjects"}`;
    }
}

function addSubject(name, goalHours, initialHours, examDate, notes) {
    const cleanName = name.trim();

    if (!cleanName) return "Please enter a subject name.";

    if (subjects.some(subject =>
        subject.name.toLowerCase() === cleanName.toLowerCase()
    )) {
        return "This subject already exists.";
    }

    if (!Number.isFinite(goalHours) || goalHours <= 0) {
        return "Please enter a valid goal greater than 0 hours.";
    }

    if (!Number.isFinite(initialHours) || initialHours < 0) {
        return "Please enter valid previous study hours.";
    }

    if (initialHours > goalHours) {
        return "Hours already done cannot be greater than the goal hours.";
    }

    if (examDate && Number.isNaN(new Date(`${examDate}T00:00:00`).getTime())) {
        return "Please enter a valid exam date.";
    }

    const subject = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        name: cleanName,
        goalHours,
        initialHours,
        examDate,
        notes: notes.trim()
    };

    subjects.push(subject);
    saveSubjects();

    displaySubjects();
    displayDashboard();
    displayWeeklySummary();

    return "";
}

if (subjectForm) {
    subjectForm.addEventListener("submit", event => {
        event.preventDefault();

        const result = addSubject(
            subjectNameInput.value,
            Number(subjectGoalInput.value),
            Number(subjectInitialHoursInput.value),
            subjectExamDateInput.value,
            subjectNotesInput.value
        );

        if (message) {
            message.textContent = result || "Subject added successfully.";
        }

        if (!result) {
            subjectForm.reset();
            subjectGoalInput.value = 40;
            subjectInitialHoursInput.value = 0;
        }
    });
}

if (showAddSubjectButton) {
    showAddSubjectButton.addEventListener("click", () => {
        showPage("subjects");
        if (subjectNameInput) subjectNameInput.focus();
    });
}

function deleteSubject(subjectId) {
    if (selectedSubject === subjectId && timerStatus !== "stopped") {
        alert("Save or reset the current session before deleting this subject.");
        return;
    }

    if (!confirm("Are you sure you want to delete this subject?")) return;

    subjects = subjects.filter(subject => subject.id !== subjectId);
    saveSubjects();

    displaySubjects();
    displayDashboard();
    displayWeeklySummary();
    displayCalendar();
}


function getSelectedDuration() {
    if (!timerPreset) return null;

    if (timerPreset.value === "countup") return null;

    if (timerPreset.value === "custom") {
        const minutes = Number(customMinutes.value);

        if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) {
            return false;
        }

        return minutes * 60;
    }

    const duration = Number(timerPreset.value);

    if (!Number.isFinite(duration) || duration <= 0) {
        return false;
    }

    return duration * 60;
}

function updateTimerSettings() {
    if (!timerPreset || !timerDisplay) return;

    if (timerStatus !== "stopped" || elapsedSeconds > 0) return;

    timerType = timerPreset.value;

    if (customDurationGroup) {
        customDurationGroup.hidden = timerType !== "custom";
    }

    const duration = getSelectedDuration();

    if (duration === false) {
        if (timerMessage) {
            timerMessage.textContent =
                "Please enter a duration between 1 and 600 minutes.";
        }
        return;
    }

    remainingSeconds = duration || 0;
    totalDurationSeconds = duration || 0;

    updateTimerDisplay();

    if (timerMessage) {
        timerMessage.textContent = timerType === "countup"
            ? "Count up is ready. Study for as long as you need."
            : `Your ${duration / 60}-minute timer is ready.`;
    }
}

if (timerPreset) {
    timerPreset.addEventListener("change", updateTimerSettings);
}

if (customMinutes) {
    customMinutes.addEventListener("change", updateTimerSettings);
}

function updateTimerRing() {
    if (!timerProgressRing) return;

    let progress = 1;

    if (timerType !== "countup" && totalDurationSeconds > 0) {
        progress = remainingSeconds / totalDurationSeconds;
    }

    progress = Math.max(0, Math.min(progress, 1));

    timerProgressRing.style.strokeDasharray = timerCircumference;
    timerProgressRing.style.strokeDashoffset =
        timerCircumference * (1 - progress);
}

function updateTimerDisplay() {
    if (!timerDisplay) return;

    const shownSeconds = timerType === "countup"
        ? elapsedSeconds
        : remainingSeconds;

    timerDisplay.textContent = formatTimerTime(shownSeconds);

    if (timerStatusText) {
        if (timerStatus === "running") {
            timerStatusText.textContent = "TIME TO FOCUS";
        } else if (timerStatus === "paused") {
            timerStatusText.textContent = "TIMER PAUSED";
        } else if (timerStatus === "finished") {
            timerStatusText.textContent = "TIME COMPLETED";
        } else {
            timerStatusText.textContent = timerType === "countup"
                ? "COUNT UP"
                : "READY TO FOCUS";
        }
    }

    updateTimerRing();

    if (startButton) {
        startButton.disabled =
            timerStatus === "running" || timerStatus === "finished";
    }

    if (pauseButton) {
        pauseButton.disabled = timerStatus !== "running";
    }

    if (saveSessionButton) {
        saveSessionButton.disabled =
            elapsedSeconds <= 0 || !selectedSubject;
    }

    if (resetButton) {
        resetButton.disabled =
            timerStatus === "stopped" && elapsedSeconds === 0;
    }

    if (timerPreset) {
        timerPreset.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }

    if (customMinutes) {
        customMinutes.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }

    if (timerSubject) {
        timerSubject.disabled =
            timerStatus === "running" || timerStatus === "paused";
    }
}

function updateRunningTimer() {
    if (timerStatus !== "running" || runStartedAt === null) return;

    const currentRunSeconds = Math.floor(
        (Date.now() - runStartedAt) / 1000
    );

    elapsedSeconds = elapsedAtStart + currentRunSeconds;

    if (timerType !== "countup") {
        remainingSeconds = Math.max(
            totalDurationSeconds - elapsedSeconds,
            0
        );

        if (remainingSeconds <= 0) {
            remainingSeconds = 0;
            clearInterval(timerInterval);
            timerInterval = null;
            runStartedAt = null;
            timerStatus = "finished";

            if (timerMessage) {
                timerMessage.textContent =
                    "Your timer is complete. Save your session to add it to your history.";
            }

            updateTimerDisplay();
            return;
        }
    }

    updateTimerDisplay();
}

function startTimer() {
    if (timerStatus === "running" || timerStatus === "finished") return;

    if (!selectedSubject && timerSubject) {
        selectedSubject = timerSubject.value;
    }

    if (!selectedSubject) {
        if (timerMessage) {
            timerMessage.textContent =
                "Please select a subject before starting.";
        }

        if (timerSubject) timerSubject.focus();
        return;
    }

    if (!subjects.some(subject => subject.id === selectedSubject)) {
        if (timerMessage) {
            timerMessage.textContent =
                "This subject is no longer available. Please choose another subject.";
        }
        return;
    }

    const duration = getSelectedDuration();

    if (duration === false) {
        if (timerMessage) {
            timerMessage.textContent =
                "Please enter a valid custom duration (1 to 600 minutes).";
        }
        return;
    }

    if (timerStatus === "stopped" && elapsedSeconds === 0) {
        timerType = timerPreset.value;
        remainingSeconds = duration || 0;
        totalDurationSeconds = duration || 0;
        sessionStartTime = new Date();
    }

    timerStatus = "running";
    elapsedAtStart = elapsedSeconds;
    runStartedAt = Date.now();

    if (timerMessage) {
        timerMessage.textContent =
            "Your study session is in progress. Keep going!";
    }

    updateTimerDisplay();

    clearInterval(timerInterval);
    timerInterval = setInterval(updateRunningTimer, 250);
}

function pauseTimer() {
    if (timerStatus !== "running") return;

    updateRunningTimer();

    if (timerStatus === "finished") return;

    clearInterval(timerInterval);
    timerInterval = null;
    runStartedAt = null;
    timerStatus = "paused";

    if (timerMessage) {
        timerMessage.textContent =
            "Timer paused. You can continue whenever you're ready.";
    }

    updateTimerDisplay();
}

function saveCurrentSession() {
    if (timerStatus === "running") {
        updateRunningTimer();
    }

    if (!selectedSubject || elapsedSeconds <= 0) {
        if (timerMessage) {
            timerMessage.textContent =
                "Start studying before saving a session.";
        }
        return;
    }

    const subject = subjects.find(item =>
        item.id === selectedSubject
    );

    if (!subject) {
        if (timerMessage) {
            timerMessage.textContent =
                "This subject is no longer available. Please select another subject.";
        }
        return;
    }

    const endTime = new Date();

    const startTime = sessionStartTime ||
        new Date(endTime.getTime() - elapsedSeconds * 1000);

    const session = {
        id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
        subjectId: subject.id,
        subjectName: subject.name,
        startTime: startTime.toISOString(),
        endTime: endTime.toISOString(),
        durationMs: elapsedSeconds * 1000
    };

    studySessions.push(session);
    saveSessions();

    clearInterval(timerInterval);
    timerInterval = null;

    timerStatus = "stopped";
    elapsedSeconds = 0;
    remainingSeconds = 0;
    totalDurationSeconds = 0;
    selectedSubject = "";
    sessionStartTime = null;
    runStartedAt = null;
    elapsedAtStart = 0;

    if (timerSubject) timerSubject.value = "";

    const duration = getSelectedDuration();

    if (timerType !== "countup" && duration && duration !== false) {
        remainingSeconds = duration;
        totalDurationSeconds = duration;
    }

    updateTimerDisplay();

    if (timerMessage) {
        timerMessage.textContent =
            "Your study session has been saved successfully.";
    }

    refreshAllDisplays();
}

function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;

    timerStatus = "stopped";
    elapsedSeconds = 0;
    selectedSubject = "";
    sessionStartTime = null;
    runStartedAt = null;
    elapsedAtStart = 0;

    if (timerSubject) timerSubject.value = "";

    const duration = getSelectedDuration();

    remainingSeconds = duration && duration !== false ? duration : 0;
    totalDurationSeconds = duration && duration !== false ? duration : 0;

    if (timerMessage) {
        timerMessage.textContent =
            "Timer reset. Your unsaved time was not added to your history.";
    }

    updateTimerDisplay();
}

if (startButton) {
    startButton.addEventListener("click", startTimer);
}

if (pauseButton) {
    pauseButton.addEventListener("click", pauseTimer);
}

if (saveSessionButton) {
    saveSessionButton.addEventListener("click", saveCurrentSession);
}

if (resetButton) {
    resetButton.addEventListener("click", resetTimer);
}

if (timerSubject) {
    timerSubject.addEventListener("change", () => {
        selectedSubject = timerSubject.value;
        updateTimerDisplay();
    });
}

function getWeekStart(date = new Date()) {
    const start = new Date(date);
    const day = (start.getDay() + 6) % 7;

    start.setDate(start.getDate() - day);
    start.setHours(0, 0, 0, 0);

    return start;
}

function getWeeklySessions() {
    const startOfWeek = getWeekStart();
    const endOfWeek = new Date(startOfWeek);

    endOfWeek.setDate(startOfWeek.getDate() + 7);

    return studySessions.filter(session => {
        const date = getSessionDate(session);
        return date && date >= startOfWeek && date < endOfWeek;
    });
}

function getCurrentStreak() {
    const uniqueDates = [
        ...new Set(
            studySessions
                .map(session => getSessionDate(session))
                .filter(Boolean)
                .map(date => getLocalDateKey(date))
        )
    ];

    if (uniqueDates.length === 0) return 0;

    const dates = uniqueDates
        .map(key => {
            const [year, month, day] = key.split("-").map(Number);
            return new Date(year, month - 1, day);
        })
        .sort((a, b) => b - a);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (
        dates[0].getTime() !== today.getTime() &&
        dates[0].getTime() !== yesterday.getTime()
    ) {
        return 0;
    }

    let streak = 1;
    let previous = dates[0];

    for (let index = 1; index < dates.length; index++) {
        const expectedDate = new Date(previous);
        expectedDate.setDate(expectedDate.getDate() - 1);

        if (dates[index].getTime() === expectedDate.getTime()) {
            streak++;
            previous = dates[index];
        } else {
            break;
        }
    }

    return streak;
}

function displayDashboard() {
    const todaySessions = getSessionsForDate(new Date());

    const todayTotal = todaySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("todayFocus", formatReadableTime(todayTotal));
    setText("completedSessions", todaySessions.length);

    const streak = getCurrentStreak();

    setText(
        "currentStreak",
        `${streak} ${streak === 1 ? "day" : "days"}`
    );

    const weeklyTotal = getWeeklySessions().reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("weeklyFocusStat", formatReadableTime(weeklyTotal));
    setText("weeklyPreviewTime", formatReadableTime(weeklyTotal));

    const dailyGoal = 3 * 3600000;

    const percentage = Math.min(
        Math.round(todayTotal / dailyGoal * 100),
        100
    );

    setText("goalStudyTime", formatReadableTime(todayTotal));
    setText("goalPercentage", `${percentage}%`);

    const progressBar = getElement("goalProgressBar");

    if (progressBar) {
        progressBar.style.width = `${percentage}%`;
    }

    const description = document.querySelector(".goal-description");

    if (description) {
        description.textContent = todayTotal >= dailyGoal
            ? "Excellent! You have reached today's study goal."
            : `Just ${formatReadableTime(dailyGoal - todayTotal)} more. Keep going!`;
    }
}

function displayStudyHistory() {
    const total = studySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("totalStudyTime", formatReadableTime(total));
    setText("historySessionCount", studySessions.length);

    const list = getElement("studyHistoryList");
    if (!list) return;

    list.innerHTML = "";

    const sorted = [...studySessions].sort(
        (a, b) => new Date(b.endTime) - new Date(a.endTime)
    );

    if (sorted.length === 0) {
        list.innerHTML =
            '<p class="empty-message">Your saved sessions will appear here.</p>';
        return;
    }

    sorted.forEach(session => {
        const item = document.createElement("div");
        item.className = "history-item";

        const details = document.createElement("div");

        const title = document.createElement("h4");
        title.textContent = session.subjectName || "Unknown subject";

        const date = document.createElement("p");
        const sessionDate = getSessionDate(session);

        date.textContent = sessionDate
            ? sessionDate.toLocaleString()
            : "Unknown date";

        details.append(title, date);

        const actions = document.createElement("div");
        actions.className = "history-actions";

        const duration = document.createElement("span");
        duration.textContent =
            formatReadableTime(getSessionDuration(session));

        const deleteButton = document.createElement("button");
        deleteButton.className = "session-delete-button";
        deleteButton.textContent = "Delete";

        deleteButton.addEventListener("click", () => {
            deleteStudySession(session.id);
        });

        actions.append(duration, deleteButton);
        item.append(details, actions);
        list.appendChild(item);
    });
}

function deleteStudySession(sessionId) {
    if (!confirm(
        "Are you sure you want to delete this study session? This action cannot be undone."
    )) return;

    studySessions = studySessions.filter(
        session => session.id !== sessionId
    );

    saveSessions();
    refreshAllDisplays();
}

function displayWeeklySummary() {
    const weeklySessions = getWeeklySessions();

    const total = weeklySessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText("weeklyStudyTime", formatReadableTime(total));
    setText("weeklySessionCount", weeklySessions.length);
    setText("weeklyAverageTime", formatReadableTime(total / 7));

    const weeklyGoal = 21 * 3600000;
    const goalPercentage = Math.round(total / weeklyGoal * 100);

    setText("weeklyGoalTime", formatReadableTime(total));
    setText("weeklyGoalPercentage", `${goalPercentage}%`);

    const progressBar = getElement("weeklyGoalProgressBar");

    if (progressBar) {
        progressBar.style.width =
            `${Math.min(goalPercentage, 100)}%`;
    }

    const goalDescription = getElement("weeklyGoalDescription");

    if (goalDescription) {
        goalDescription.textContent = total >= weeklyGoal
            ? "Excellent! You have reached your weekly study goal."
            : `${formatReadableTime(weeklyGoal - total)} more to reach your weekly goal. Keep going!`;
    }

    const days = [
        "Monday", "Tuesday", "Wednesday",
        "Thursday", "Friday", "Saturday", "Sunday"
    ];

    const dailyTotals = [0, 0, 0, 0, 0, 0, 0];

    weeklySessions.forEach(session => {
        const date = getSessionDate(session);
        if (!date) return;

        dailyTotals[(date.getDay() + 6) % 7] +=
            getSessionDuration(session);
    });

    const bestDayTotal = Math.max(...dailyTotals);
    const bestDayIndex = dailyTotals.indexOf(bestDayTotal);

    if (bestDayTotal > 0) {
        setText("weeklyBestDay", days[bestDayIndex]);
        setText(
            "weeklyBestDayTime",
            `${formatReadableTime(bestDayTotal)} studied`
        );
    } else {
        setText("weeklyBestDay", "-");
        setText("weeklyBestDayTime", "No study time yet");
    }

    displayWeeklySubjects(weeklySessions, total);
    displayWeeklyChart(weeklySessions);
}

function displayWeeklySubjects(weeklySessions, total) {
    const list = getElement("weeklySubjectList");
    if (!list) return;

    list.innerHTML = "";

    if (weeklySessions.length === 0) {
        list.innerHTML =
            '<p class="empty-message">Your weekly subject summary will appear here.</p>';
        return;
    }

    const subjectTotals = {};

    weeklySessions.forEach(session => {
        const name = session.subjectName || "Unknown subject";

        subjectTotals[name] =
            (subjectTotals[name] || 0) + getSessionDuration(session);
    });

    Object.entries(subjectTotals)
        .sort((a, b) => b[1] - a[1])
        .forEach(([name, duration]) => {
            const percentage = total > 0
                ? Math.round(duration / total * 100)
                : 0;

            const item = document.createElement("div");
            item.className = "weekly-subject-item";

            const details = document.createElement("div");
            details.className = "weekly-subject-details";

            const subjectName = document.createElement("strong");
            subjectName.textContent = name;

            const subjectTime = document.createElement("span");
            subjectTime.textContent =
                `${formatReadableTime(duration)} (${percentage}%)`;

            details.append(subjectName, subjectTime);

            const progressBar = document.createElement("div");
            progressBar.className = "subject-progress-bar";

            const progressFill = document.createElement("div");
            progressFill.className = "subject-progress-fill";
            progressFill.style.width = `${percentage}%`;

            progressBar.appendChild(progressFill);
            item.append(details, progressBar);
            list.appendChild(item);
        });
}

function displayWeeklyChart(weeklySessions) {
    const charts = [
        getElement("weeklyPreviewChart"),
        getElement("weeklyFullChart")
    ];

    const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
    const totals = [0, 0, 0, 0, 0, 0, 0];

    weeklySessions.forEach(session => {
        const date = getSessionDate(session);
        if (!date) return;

        totals[(date.getDay() + 6) % 7] +=
            getSessionDuration(session);
    });

    const maximum = Math.max(...totals, 1);

    charts.forEach(chart => {
        if (!chart) return;

        chart.innerHTML = "";

        days.forEach((day, index) => {
            const column = document.createElement("div");
            column.className = "chart-column";

            const value = document.createElement("small");
            value.className = "weekly-chart-value";
            value.textContent = formatReadableTime(totals[index]);

            const bar = document.createElement("div");
            bar.className = "chart-bar";
            bar.style.height =
                `${Math.max(totals[index] / maximum * 100, 3)}%`;

            if (totals[index] > 0) bar.classList.add("active");

            bar.title = `${day}: ${formatReadableTime(totals[index])}`;

            const label = document.createElement("span");
            label.textContent = day;

            column.append(value, bar, label);
            chart.appendChild(column);
        });
    });
}


let calendarDate = new Date();
let selectedCalendarDate = new Date();

function getMonthlySessions(year, month) {
    return studySessions.filter(session => {
        const date = getSessionDate(session);

        return date &&
            date.getFullYear() === year &&
            date.getMonth() === month;
    });
}

function getDailyStudyTotal(date) {
    return getSessionsForDate(date).reduce(
        (total, session) => total + getSessionDuration(session),
        0
    );
}

function displayCalendar() {
    const calendarDays = getElement("calendarDays");
    if (!calendarDays) return;

    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();

    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);

    const startingDay = (firstDay.getDay() + 6) % 7;
    const daysInMonth = lastDay.getDate();

    const monthlySessions = getMonthlySessions(year, month);

    const monthlyTotal = monthlySessions.reduce(
        (total, session) => total + getSessionDuration(session),
        0
    );

    const activeDays = new Set(
        monthlySessions
            .map(session => getSessionDate(session))
            .filter(Boolean)
            .map(date => getLocalDateKey(date))
    );

    const activeDayCount = activeDays.size;

    setText(
        "calendarMonthTitle",
        calendarDate.toLocaleDateString("en-US", {
            month: "long",
            year: "numeric"
        })
    );

    setText("calendarMonthlyTime", formatReadableTime(monthlyTotal));
    setText("calendarMonthlySessions", monthlySessions.length);
    setText("calendarActiveDays", activeDayCount);

    setText(
        "calendarDailyAverage",
        activeDayCount > 0
            ? formatReadableTime(monthlyTotal / activeDayCount)
            : "0m"
    );

    calendarDays.innerHTML = "";

    for (let index = 0; index < startingDay; index++) {
        const emptyDay = document.createElement("div");
        emptyDay.className = "calendar-day empty-day";
        calendarDays.appendChild(emptyDay);
    }

    const todayKey = getLocalDateKey(new Date());
    const selectedKey = getLocalDateKey(selectedCalendarDate);

    for (let day = 1; day <= daysInMonth; day++) {
        const date = new Date(year, month, day);
        const dateKey = getLocalDateKey(date);

        const dailySessions = getSessionsForDate(date);

        const dailyTotal = dailySessions.reduce(
            (total, session) => total + getSessionDuration(session),
            0
        );

        const dayElement = document.createElement("button");
        dayElement.type = "button";
        dayElement.className = "calendar-day";

        let level = 0;

        if (dailyTotal > 0) {
            if (dailyTotal < 3600000) {
                level = 1;
            } else if (dailyTotal < 10800000) {
                level = 2;
            } else {
                level = 3;
            }
        }

        dayElement.classList.add(`level-${level}`);

        if (dateKey === todayKey) dayElement.classList.add("today");
        if (dateKey === selectedKey) dayElement.classList.add("selected");

        const dayNumber = document.createElement("span");
        dayNumber.textContent = day;
        dayElement.appendChild(dayNumber);

        if (dailyTotal > 0) {
            const activity = document.createElement("small");
            activity.textContent = formatReadableTime(dailyTotal);
            dayElement.appendChild(activity);
        }

        dayElement.title =
            `${date.toDateString()} - ${formatReadableTime(dailyTotal)}`;

        dayElement.addEventListener("click", () => {
            selectedCalendarDate = new Date(date);
            displayCalendar();
            displaySelectedCalendarDay();
        });

        calendarDays.appendChild(dayElement);
    }

    displaySelectedCalendarDay();
}

function displaySelectedCalendarDay() {
    const date = selectedCalendarDate;
    const sessions = getSessionsForDate(date);

    const total = sessions.reduce(
        (sum, session) => sum + getSessionDuration(session),
        0
    );

    setText(
        "selectedCalendarDate",
        date.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric",
            year: "numeric"
        })
    );

    setText("selectedDayStudyTime", formatReadableTime(total));
    setText("selectedDaySessionCount", sessions.length);

    const list = getElement("selectedDaySessions");
    if (!list) return;

    list.innerHTML = "";

    if (sessions.length === 0) {
        list.innerHTML =
            '<p class="empty-message">No study sessions recorded for this day.</p>';
        return;
    }

    sessions.forEach(session => {
        const item = document.createElement("div");
        item.className = "selected-day-activity";

        const details = document.createElement("div");

        const subject = document.createElement("strong");
        subject.textContent = session.subjectName || "Unknown subject";

        const time = document.createElement("p");

        const start = session.startTime
            ? new Date(session.startTime)
            : null;

        const end = new Date(session.endTime);

        time.textContent = start && !Number.isNaN(start.getTime())
            ? `${start.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} - ${end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
            : end.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

        const duration = document.createElement("span");
        duration.textContent =
            formatReadableTime(getSessionDuration(session));

        details.append(subject, time);
        item.append(details, duration);
        list.appendChild(item);
    });
}

const previousMonthButton = getElement("previousMonthButton");
const nextMonthButton = getElement("nextMonthButton");
const todayCalendarButton = getElement("todayCalendarButton");

if (previousMonthButton) {
    previousMonthButton.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() - 1);
        displayCalendar();
    });
}

if (nextMonthButton) {
    nextMonthButton.addEventListener("click", () => {
        calendarDate.setMonth(calendarDate.getMonth() + 1);
        displayCalendar();
    });
}

if (todayCalendarButton) {
    todayCalendarButton.addEventListener("click", () => {
        calendarDate = new Date();
        selectedCalendarDate = new Date();
        displayCalendar();
    });
}

function displayCurrentDate() {
    setText(
        "currentDate",
        new Date().toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric"
        })
    );
}

const lightModeButton = getElement("lightModeButton");
const darkModeButton = getElement("darkModeButton");
const lightCheck = getElement("lightCheck");
const darkCheck = getElement("darkCheck");
const themeMessage = getElement("themeMessage");

function updateThemeButtons(theme) {
    if (lightModeButton) {
        lightModeButton.classList.toggle("active", theme === "light");
    }

    if (darkModeButton) {
        darkModeButton.classList.toggle("active", theme === "dark");
    }

    if (lightCheck) {
        lightCheck.textContent = theme === "light" ? "✓" : "";
    }

    if (darkCheck) {
        darkCheck.textContent = theme === "dark" ? "✓" : "";
    }
}

function setTheme(theme, showMessage = true) {
    const selectedTheme = theme === "dark" ? "dark" : "light";

    document.body.classList.toggle(
        "dark-mode",
        selectedTheme === "dark"
    );

    localStorage.setItem("studySpaceTheme", selectedTheme);
    updateThemeButtons(selectedTheme);

    if (themeMessage && showMessage) {
        themeMessage.textContent = selectedTheme === "dark"
            ? "Dark mode is now enabled."
            : "Light mode is now enabled.";
    }
}

function initializeTheme() {
    const savedTheme =
        localStorage.getItem("studySpaceTheme") || "light";

    setTheme(savedTheme, false);
}

if (lightModeButton) {
    lightModeButton.addEventListener("click", () => setTheme("light"));
}

if (darkModeButton) {
    darkModeButton.addEventListener("click", () => setTheme("dark"));
}

const backgroundOptions = document.querySelectorAll(".background-option");
const customBackgroundInput = getElement("customBackgroundInput");
const removeCustomBackgroundButton = getElement("removeCustomBackgroundButton");
const backgroundMessage = getElement("backgroundMessage");

const backgroundPresets = {
    default: "",
    nature: "linear-gradient(135deg, #dcefdc, #edf5e9, #c8dfd0)",
    space: "linear-gradient(135deg, #171b3a, #34346b, #171b3a)",
    ocean: "linear-gradient(135deg, #c7e9f5, #d9f3f4, #9bcbdc)"
};

function applyBackground(background) {
    document.body.classList.remove("custom-background");

    document.body.style.backgroundImage =
        backgroundPresets[background] || "";

    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    document.body.style.backgroundAttachment = "fixed";

    backgroundOptions.forEach(option => {
        const isSelected =
            option.dataset.background === background;

        option.classList.toggle("active", isSelected);

        const check = option.querySelector(".background-check");

        if (check) check.textContent = isSelected ? "✓" : "";
    });

    localStorage.setItem("studySpaceBackground", background);
    localStorage.removeItem("studySpaceCustomBackground");
}

function applyCustomBackground(imageData) {
    document.body.classList.add("custom-background");

    document.body.style.backgroundImage = `url("${imageData}")`;
    document.body.style.backgroundSize = "cover";
    document.body.style.backgroundPosition = "center";
    document.body.style.backgroundRepeat = "no-repeat";
    document.body.style.backgroundAttachment = "fixed";

    backgroundOptions.forEach(option => {
        option.classList.remove("active");

        const check = option.querySelector(".background-check");
        if (check) check.textContent = "";
    });

    localStorage.setItem("studySpaceBackground", "custom");
}

function initializeBackground() {
    const savedBackground =
        localStorage.getItem("studySpaceBackground") || "default";

    const customImage =
        localStorage.getItem("studySpaceCustomBackground");

    if (savedBackground === "custom" && customImage) {
        applyCustomBackground(customImage);
    } else {
        applyBackground(
            backgroundPresets[savedBackground] !== undefined
                ? savedBackground
                : "default"
        );
    }
}

backgroundOptions.forEach(option => {
    option.addEventListener("click", () => {
        const background = option.dataset.background;

        if (!Object.prototype.hasOwnProperty.call(
            backgroundPresets,
            background
        )) return;

        applyBackground(background);

        if (backgroundMessage) {
            backgroundMessage.textContent =
                "Background updated successfully.";
        }
    });
});

if (customBackgroundInput) {
    customBackgroundInput.addEventListener("change", event => {
        const file = event.target.files[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Please choose a valid image file.";
            }

            customBackgroundInput.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Please choose an image smaller than 2 MB.";
            }

            customBackgroundInput.value = "";
            return;
        }

        const reader = new FileReader();

        reader.onload = () => {
            try {
                localStorage.setItem(
                    "studySpaceCustomBackground",
                    reader.result
                );

                applyCustomBackground(reader.result);

                if (backgroundMessage) {
                    backgroundMessage.textContent =
                        "Your custom background has been saved.";
                }
            } catch (error) {
                if (backgroundMessage) {
                    backgroundMessage.textContent =
                        "The image could not be saved. Please choose a smaller image.";
                }

                console.error("Background upload error:", error);
            }
        };

        reader.onerror = () => {
            if (backgroundMessage) {
                backgroundMessage.textContent =
                    "Could not read this image. Please try another file.";
            }
        };

        reader.readAsDataURL(file);
    });
}

if (removeCustomBackgroundButton) {
    removeCustomBackgroundButton.addEventListener("click", () => {
        localStorage.removeItem("studySpaceCustomBackground");
        applyBackground("default");

        if (customBackgroundInput) {
            customBackgroundInput.value = "";
        }

        if (backgroundMessage) {
            backgroundMessage.textContent =
                "Your custom background has been removed.";
        }
    });
}

function refreshAllDisplays() {
    displaySubjects();
    displayDashboard();
    displayStudyHistory();
    displayWeeklySummary();
    displayCalendar();
}

let studySpaceInitialized = false;

function initializeStudySpace() {
    if (!studySpaceInitialized) {
        initializeTheme();
        initializeBackground();
        initializeSidebar();
        displayCurrentDate();

        studySpaceInitialized = true;
    }

    displaySubjects();
    updateTimerSettings();
    updateTimerDisplay();
    displayStudyHistory();
    displayWeeklySummary();
    displayDashboard();
    displayCalendar();

    showPage("timer");
}

showLoginScreen();
