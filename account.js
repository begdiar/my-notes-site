const USERS_KEY = "users_list";
const SESSION_KEY = "current_user";

// элементы формы
const nameEl = document.getElementById("name");
const emailEl = document.getElementById("email");
const passEl = document.getElementById("password");

const registerBtn = document.getElementById("register");
const loginBtn = document.getElementById("login");
const logoutBtn = document.getElementById("logout");

const authSection = document.getElementById("auth-section");
const profileSection = document.getElementById("profile-section");

const profileName = document.getElementById("profile-name");
const profileEmail = document.getElementById("profile-email");

// helpers
function loadUsers() {
  const raw = localStorage.getItem(USERS_KEY);
  return raw ? JSON.parse(raw) : [];
}

function saveUsers(users) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

function setCurrentUser(user) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(user));
}

function getCurrentUser() {
  const raw = localStorage.getItem(SESSION_KEY);
  return raw ? JSON.parse(raw) : null;
}

function clearCurrentUser() {
  localStorage.removeItem(SESSION_KEY);
}

function showProfile(user) {
  profileName.textContent = user.name;
  profileEmail.textContent = user.email;
  authSection.style.display = "none";
  profileSection.style.display = "block";
}

function showAuth() {
  authSection.style.display = "block";
  profileSection.style.display = "none";
}

// регистрация
registerBtn.addEventListener("click", () => {
  const name = nameEl.value.trim();
  const email = emailEl.value.trim();
  const password = passEl.value.trim();

  if (!name || !email || !password) {
    alert("Введите имя, email и пароль!");
    return;
  }

  const users = loadUsers();
  if (users.find(u => u.email === email)) {
    alert("Такой email уже зарегистрирован!");
    return;
  }

  const newUser = { name, email, password };
  users.push(newUser);
  saveUsers(users);
  setCurrentUser(newUser);
  showProfile(newUser);
});

// вход
loginBtn.addEventListener("click", () => {
  const email = emailEl.value.trim();
  const password = passEl.value.trim();

  if (!email || !password) {
    alert("Введите email и пароль!");
    return;
  }

  const users = loadUsers();
  const user = users.find(u => u.email === email && u.password === password);

  if (user) {
    setCurrentUser(user);
    showProfile(user);
  } else {
    alert("Неверный email или пароль!");
  }
});

// выход
logoutBtn.addEventListener("click", () => {
  clearCurrentUser();
  showAuth();
});

// при загрузке
const currentUser = getCurrentUser();
if (currentUser) {
  showProfile(currentUser);
} else {
  showAuth();
}
