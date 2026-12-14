const $ = id => document.getElementById(id);
const doorScreen = $("doorScreen"), formScreen = $("formScreen"), giftScreen = $("giftScreen"), cardScreen = $("cardScreen"), notFoundScreen = $("notFoundScreen");
let currentShareUrl = "";
let selectedPhoto = null;
let loadedGreeting = null;

function show(screen) {
  [doorScreen, formScreen, giftScreen, cardScreen, notFoundScreen].forEach(s => s.hidden = s !== screen);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openDoors() {
  const doors = document.querySelectorAll(".wood-door");
  doors[0].animate([{ transform: "perspective(800px) rotateY(0)" }, { transform: "perspective(800px) rotateY(-75deg)" }], { duration: 650, fill: "forwards" });
  doors[1].animate([{ transform: "perspective(800px) rotateY(0)" }, { transform: "perspective(800px) rotateY(75deg)" }], { duration: 650, fill: "forwards" });
  setTimeout(() => {
    show(formScreen);
    doors.forEach(d => d.getAnimations().forEach(a => a.cancel()));
  }, 650);
}
$("bellButton").addEventListener("click", openDoors);

function displayGreeting(greeting) {
  if (!greeting || typeof greeting.sender !== "string" || typeof greeting.recipient !== "string" || !greeting.sender.trim() || !greeting.recipient.trim()) {
    show(notFoundScreen);
    return;
  }
  loadedGreeting = greeting;
  $("giftRecipientName").textContent = `${greeting.recipient}, someone has sent you a Christmas surprise!`;
  document.title = `A Christmas surprise for ${greeting.recipient}`;
  show(giftScreen);
}

$("recipientPhoto").addEventListener("change", event => {
  const file = event.target.files && event.target.files[0];
  $("formError").textContent = "";
  if (!file) {
    selectedPhoto = null;
    $("photoPreviewWrap").hidden = true;
    return;
  }
  if (!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)) {
    event.target.value = "";
    selectedPhoto = null;
    $("formError").textContent = "Choose a JPG, PNG, WEBP or GIF picture.";
    $("photoPreviewWrap").hidden = true;
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    event.target.value = "";
    selectedPhoto = null;
    $("formError").textContent = "The picture must be 5 MB or smaller.";
    $("photoPreviewWrap").hidden = true;
    return;
  }
  selectedPhoto = file;
  $("photoPreview").src = URL.createObjectURL(file);
  $("photoPreviewWrap").hidden = false;
});
$("removePhotoButton").addEventListener("click", () => {
  $("recipientPhoto").value = "";
  $("photoPreview").removeAttribute("src");
  $("photoPreviewWrap").hidden = true;
  selectedPhoto = null;
});

$("createForm").addEventListener("submit", async e => {
  e.preventDefault();
  const sender = $("sender").value.trim();
  const recipient = $("recipient").value.trim();
  const error = $("formError");
  const go = $("goButton");
  error.textContent = "";
  $("linkResult").hidden = true;
  if (!sender || !recipient) {
    error.textContent = "Please enter both names.";
    return;
  }
  go.disabled = true;
  go.textContent = "CREATING YOUR LINK…";
  try {
    const formData = new FormData();
    formData.append("sender", sender);
    formData.append("recipient", recipient);
    if (selectedPhoto) formData.append("recipientPhoto", selectedPhoto);
    const response = await fetch("/api/greetings", { method: "POST", body: formData });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The greeting could not be created.");
    currentShareUrl = new URL(result.url, window.location.origin).href;
    $("generatedLink").value = currentShareUrl;
    $("openLinkButton").href = currentShareUrl;
    $("linkResult").hidden = false;
    $("linkResult").scrollIntoView({ behavior: "smooth", block: "nearest" });
  } catch (err) {
    error.textContent = err.message || "Could not connect to the server. Please try again.";
  } finally {
    go.disabled = false;
    go.innerHTML = "✦ &nbsp; GO &nbsp; ➜";
  }
});

async function copyLink() {
  if (!currentShareUrl) return false;
  try {
    await navigator.clipboard.writeText(currentShareUrl);
    return true;
  } catch {
    const field = $("generatedLink");
    field.focus();
    field.select();
    field.setSelectionRange(0, field.value.length);
    return document.execCommand("copy");
  }
}
$("copyButton").addEventListener("click", async () => {
  const copied = await copyLink();
  $("copyButton").textContent = copied ? "COPIED!" : "SELECT AND COPY";
  setTimeout(() => $("copyButton").textContent = "COPY LINK", 1800);
});

$("shareButton").addEventListener("click", async () => {
  if (!currentShareUrl) return;
  const shareData = { title: "A Christmas surprise", text: "I've made a Christmas greeting for you. Open your surprise!", url: currentShareUrl };
  if (navigator.share) {
    try { await navigator.share(shareData); }
    catch (err) { if (err.name !== "AbortError") alert("You can copy the link and share it."); }
  } else {
    const copied = await copyLink();
    alert(copied ? "Link copied. Paste it into WhatsApp or another app." : "Please select and copy the link from the box above.");
  }
});

function openGift() {
  if (!loadedGreeting) {
    show(notFoundScreen);
    return;
  }
  const gift = $("openGiftButton");
  gift.classList.add("gift-opening");
  setTimeout(() => {
    const greeting = loadedGreeting;
    $("fromName").textContent = greeting.sender;
    $("toName").textContent = greeting.recipient;
    $("recipientHeadline").textContent = `A Christmas wish for ${greeting.recipient}`;
    const photoWrap = $("recipientPhotoCardWrap");
    if (greeting.photo) {
      $("recipientPhotoCard").src = greeting.photo;
      photoWrap.hidden = false;
    } else {
      $("recipientPhotoCard").removeAttribute("src");
      photoWrap.hidden = true;
    }
    document.title = `Merry Christmas, ${greeting.recipient}!`;
    show(cardScreen);
    const card = document.querySelector(".beautiful-card");
    if (card && card.animate) card.animate(
      [{ opacity: 0, transform: "translateY(35px) scale(.92)" }, { opacity: 1, transform: "translateY(0) scale(1)" }],
      { duration: 700, easing: "cubic-bezier(.2,.8,.2,1)" }
    );
  }, 850);
}

$("openGiftButton").addEventListener("click", openGift);

$("makeOwnButton").addEventListener("click", () => {
  history.pushState({}, "", "/");
  $("createForm").reset();
  selectedPhoto = null;
  $("photoPreviewWrap").hidden = true;
  $("linkResult").hidden = true;
  $("formError").textContent = "";
  currentShareUrl = "";
  loadedGreeting = null;
  document.title = "A Special Christmas Surprise";
  show(doorScreen);
});
$("homeButton").addEventListener("click", () => {
  history.pushState({}, "", "/");
  show(doorScreen);
});

async function loadFromLink() {
  const match = window.location.pathname.match(/^\/g\/([^/]+)\/?$/);
  if (match) {
    try {
      const response = await fetch(`/api/greetings/${encodeURIComponent(match[1])}`);
      if (!response.ok) throw new Error("Greeting not found");
      displayGreeting(await response.json());
    } catch {
      show(notFoundScreen);
    }
    return;
  }
  show(doorScreen);
}
loadFromLink();

function getNextChristmas() {
  const now = new Date();
  let year = now.getFullYear();
  let target = new Date(year, 11, 25, 0, 0, 0, 0);
  if (now >= target) target = new Date(year + 1, 11, 25, 0, 0, 0, 0);
  return target;
}
let christmasTarget = getNextChristmas();
function updateChristmasCountdown() {
  const now = new Date();
  if (now >= christmasTarget) christmasTarget = getNextChristmas();
  const remaining = Math.max(0, christmasTarget - now.getTime());
  const days = Math.floor(remaining / 86400000);
  const hours = Math.floor((remaining % 86400000) / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  const seconds = Math.floor((remaining % 60000) / 1000);
  const values = { countDays: days, countHours: String(hours).padStart(2, "0"), countMinutes: String(minutes).padStart(2, "0"), countSeconds: String(seconds).padStart(2, "0") };
  Object.entries(values).forEach(([id, value]) => { const el = document.getElementById(id); if (el) el.textContent = value; });
  const yearEl = document.getElementById("christmasYear");
  if (yearEl) yearEl.textContent = christmasTarget.getFullYear();
  document.querySelectorAll(".count-days-inline").forEach(el => el.textContent = days);
}
updateChristmasCountdown();
setInterval(updateChristmasCountdown, 1000);
