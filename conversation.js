// conversation.js
// Intelligent WhatsApp Business Assistant for My Mercury Dry Cleaners, Mahoba
// Powered by Multi-Provider AI (Google Gemini 2.0 Flash / Groq Llama 3.3)
// with zero-latency Instant Fallback to Local Smart NLP & Price Search

const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { generateSmartReply } = require("./ai-service");
const { recordEnquiry, resolveEnquiry } = require("./reminders");

const sessions = new Map(); // key: customer phone number, value: session object

// ---------------------------------------------------------------------
// Authentic Business Information (Mahoba)
// ---------------------------------------------------------------------
const SHOP_NAME = "My Mercury Dry Cleaners";
const SHOP_PHONE = "9151517444";
const AI_PHONE = "8004430989";
const SHOP_MAPS_URL = "https://maps.app.goo.gl/xxveghHtvhFcEq65A";
const SHOP_ADDRESS_SHORT = "1st Floor, In front of Shukwari Bazar, Mahoba";
const SHOP_ADDRESS_FULL =
  "1st Floor, In front of Shukwari Bazar, Near Old Private Bus Stand, Mahoba, Uttar Pradesh - 210427";

function getShopStatus() {
  const now = new Date();
  const istDateString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const istDate = new Date(istDateString);

  const dayOfWeek = istDate.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const dayName = days[dayOfWeek];

  const hours = istDate.getHours();
  const minutes = istDate.getMinutes();
  const currentTotalMinutes = hours * 60 + minutes;

  const isSunday = (dayOfWeek === 0);
  const openMinutes = isSunday ? (10 * 60) : (9 * 60 + 30); // 10:00 AM or 09:30 AM
  const closeMinutes = isSunday ? (20 * 60) : (20 * 60 + 30); // 08:00 PM or 08:30 PM

  const isOpen = currentTotalMinutes >= openMinutes && currentTotalMinutes < closeMinutes;

  const timeFormatted = now.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });

  const todayCloseTime = isSunday ? "रात 08:00 PM" : "रात 08:30 PM";
  let nextOpenDesc = "";
  if (isOpen) {
    nextOpenDesc = `दुकान आज ${todayCloseTime} तक खुली रहेगी। आप कपड़े ला सकते हैं! ✨`;
  } else if (currentTotalMinutes < openMinutes) {
    const openTimeStr = isSunday ? "10:00 AM" : "09:30 AM";
    nextOpenDesc = `दुकान आज सुबह ${openTimeStr} पर खुलेगी। आप सुबह कपड़े ला सकते हैं!`;
  } else {
    const tomorrowIsSunday = dayOfWeek === 6;
    const openTimeStr = tomorrowIsSunday ? "10:00 AM (Sunday)" : "09:30 AM";
    nextOpenDesc = `दुकान आज बंद हो चुकी है और कल सुबह ${openTimeStr} पर खुलेगी। आप कल कपड़े ला सकते हैं!`;
  }

  return {
    isOpen,
    dayName,
    timeFormatted,
    todayCloseTime,
    nextOpenDesc,
    statusText: isOpen ? "OPEN" : "CLOSED"
  };
}

function getShopTimingStatusMessage() {
  const status = getShopStatus();
  if (status.isOpen) {
    return (
      `📍 *${SHOP_NAME} — Current Status*\n\n` +
      `✅ *जी हाँ, दुकान अभी खुली है! (Store is Currently Open)*\n\n` +
      `🕒 *अभी का समय:* ${status.timeFormatted} (${status.dayName})\n` +
      `✨ ${status.nextOpenDesc}\n\n` +
      `🕒 *दुकान का समय (Working Hours):*\n` +
      `• *Monday to Saturday:* 09:30 AM to 08:30 PM\n` +
      `• *Sunday:* 10:00 AM to 08:00 PM\n\n` +
      `📍 *स्थान:* ${SHOP_ADDRESS_SHORT}\n` +
      `📞 *कॉल / पूछताछ:* ${SHOP_PHONE}`
    );
  } else {
    return (
      `📍 *${SHOP_NAME} — Current Status*\n\n` +
      `⛔ *दुकान अभी बंद है (Store is Currently Closed)*\n\n` +
      `🕒 *अभी का समय:* ${status.timeFormatted} (${status.dayName})\n` +
      `🌙 ${status.nextOpenDesc}\n\n` +
      `🕒 *दुकान का समय (Working Hours):*\n` +
      `• *Monday to Saturday:* 09:30 AM to 08:30 PM\n` +
      `• *Sunday:* 10:00 AM to 08:00 PM\n\n` +
      `📍 *स्थान:* ${SHOP_ADDRESS_SHORT}\n` +
      `📞 *कॉल / सहायता:* ${SHOP_PHONE}`
    );
  }
}

const SHOP_TIMING_TEXT = getShopTimingStatusMessage();

const DELIVERY_TIME_TEXT =
  `⏱️ *कपड़े तैयार होने का समय (Delivery & Processing Turnaround)*\n\n` +
  `• 🌿 *सामान्य दिनों में (Normal Days):* 3 से 4 दिन\n` +
  `• 👑 *शादी के सीज़न / भारी वर्कलोड में:* 4 से 5 दिन (काम की बारीकी के अनुसार)\n\n` +
  `⚠️ *संभावित विलंब सूचना:* अत्यधिक बारिश/खराब मौसम (धूप न होने पर कपड़े सुखाने में अतिरिक्त समय), बिजली आपूर्ति में बाधा या मशीनरी के दुर्लभ तकनीकी मेंटेनेंस की स्थिति में थोड़ा अतिरिक्त समय लग सकता है।\n\n` +
  `⚡ *अर्जेंट डिलीवरी (Emergency Service):* यदि आपको कपड़े बहुत जल्दी चाहिए, तो सीधे संपर्क करें: *${SHOP_PHONE}*`;

const SHOP_LOCATION_TEXT =
  `📍 *हमारा पता (Our Location)*\n\n` +
  `*${SHOP_NAME}* (Since 1980)\n` +
  `46+ वर्षों का अटूट विश्वास ✨\n\n` +
  `🏢 *पूरा पता:*\n${SHOP_ADDRESS_FULL}\n` +
  `*(शुक्रवारी बाज़ार के सामने, पुराने प्राइवेट बस स्टैंड के पास)*\n\n` +
  `🗺️ *Google Maps पर लोकेशन देखें:*\n${SHOP_MAPS_URL}\n\n` +
  `📞 *दुकान पर संपर्क करें:* ${SHOP_PHONE}`;

// ---------------------------------------------------------------------
// Special Festival / Winter Discount Offer (MM20: 16 Oct to 31 Oct 2026)
// ---------------------------------------------------------------------
function getOfferStatus() {
  const now = new Date();
  const istDateString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const istDate = new Date(istDateString);

  const offerStart = new Date("2026-10-16T00:00:00+05:30");
  const offerEnd = new Date("2026-10-31T23:59:59+05:30");
  const isActive = istDate >= offerStart && istDate <= offerEnd;

  return { isActive, offerStart, offerEnd };
}

const SPECIAL_OFFER_TEXT =
  `🎉 *Upcoming Winter Special Offer — Blanket Dry Cleaning!* ❄️🛏️\n\n` +
  `💚 Welcome to *MY MERCURY DRY CLEANERS, MAHOBA*\n\n` +
  `सर्दियों की शुरुआत पर कंबलों की प्रीमियम ड्राई क्लीनिंग पर पाइए *Flat ₹50 की विशेष छूट!* ✨\n\n` +
  `🏷️ *ऑफर रेट लिस्ट (Offer Price List):*\n` +
  `• *Single Bed Blanket (सिंगल कंबल):* ~₹250~ ➔ *₹200* (₹50 OFF)\n` +
  `• *Double Bed Blanket (डबल कंबल):* ~₹350~ ➔ *₹300* (₹50 OFF)\n` +
  `• *Heavy Double Blanket (हैवी डबल कंबल):* ~₹400~ ➔ *₹350* (₹50 OFF)\n\n` +
  `🎟️ *Coupon Code:* *WINTER50*\n` +
  `*(या बताएं: Upcoming Winter Offer)*\n` +
  `📅 *ऑफर वैलिडिटी:* *31 अक्टूबर 2026 तक सीमित* (Valid till: 31 Oct 2026)\n\n` +
  `✨ *मुख्य विशेषताएं:*\n` +
  `✅ 100% Germ-Free Deep Wool Care & Sanitization\n` +
  `✅ Soft Fluff & Fragrance Finish\n` +
  `✅ Hygienic Dust-Proof Vacuum Packing\n` +
  `✅ Doorstep Pickup & Delivery Available\n\n` +
  `📍 *स्थान:* ${SHOP_ADDRESS_SHORT}\n` +
  `📞 *दुकान / पूछताछ:* *091515 17444*\n` +
  `🤖 *My Mercury AI Assistant*\n\n` +
  `💚 अपना कूपन इस्तेमाल करने के लिए बुकिंग के समय *WINTER50* बताएं।\n\n` +
  `*धन्यवाद! आपकी पसंदीदा सफाई, हमारी जिम्मेदारी।*`;

const NO_OFFER_TEXT =
  `🎁 *ऑफर्स व डिस्काउंट (Offers & Discounts)*\n\n` +
  `वर्तमान में कोई विशेष डिस्काउंट ऑफर सक्रिय नहीं है। 😊\n\n` +
  `लेकिन हमारे सभी ड्राई क्लीनिंग व स्टीम प्रेसिंग रेट्स पहले से ही काफी किफायती और वाजिब हैं! जैसे ही कोई नया फेस्टिवल या सीज़न ऑफर आएगा, हम आपको तुरंत सूचित करेंगे। ✨\n\n` +
  `💡 किसी भी कपड़े का सामान्य रेट जानने के लिए उसका नाम लिखें (उदा. *saree*, *blazer*, *suit*, *blanket*) या *4* दबाकर पूरी रेट लिस्ट देखें।\n\n` +
  `📞 किसी भी पूछताछ के लिए सीधे कॉल करें: *${SHOP_PHONE}*`;

function getOfferMessage() {
  const { isActive } = getOfferStatus();
  return isActive ? SPECIAL_OFFER_TEXT : NO_OFFER_TEXT;
}

const SERVICES_TEXT =
  `🧺 *हमारी मुख्य सेवाएं (Our Services)*\n\n` +
  `✨ *Professional Dry Cleaning* — कोट, ब्लेज़र, सूट, शेरवानी, पैंट, शर्ट\n` +
  `👗 *Saree Care & Roll Press* — सिल्क, ज़री, बनारसी व पार्टीवियर साड़ियां\n` +
  `👑 *Bridal & Wedding Wear* — लहंगा-चोली, दुल्हन के जोड़े व भारी परिधान\n` +
  `🛏️ *Winter Care* — कंबल (Single/Double), रजाई, जैकेट, स्वेटर\n` +
  `👔 *Steam Finishing* — आधुनिक स्टीम प्रेस एवं प्रोफेशनल पैकिंग\n` +
  `🚚 *Doorstep Pickup & Delivery* — महोबा शहर में घर बैठे पिकअप सुविधा\n\n` +
  `👉 किसी भी कपड़े का रेट जानने के लिए उसका नाम लिखें (उदा. *saree*, *lehenga*, *blazer*, *blanket*) या *4* दबाकर पूरी रेट लिस्ट देखें।`;

const PICKUP_DELIVERY_TEXT =
  `🚚 *Pickup & Delivery Service Update*\n\n` +
  `Due to the unavailability of our delivery staff, we are currently unable to arrange a Pickup and drop.\n\n` +
  `(डिलीवरी स्टाफ की अनुपलब्धता के कारण, वर्तमान में हम पिकअप और ड्रॉप की सुविधा प्रदान करने में असमर्थ हैं।)\n\n` +
  `📍 *आप कपड़े सीधे हमारी दुकान पर ला सकते हैं:*\n` +
  `${SHOP_ADDRESS_SHORT}\n\n` +
  `📞 *Inquiry & Contact:* ${SHOP_PHONE}`;

const SOCIAL_MEDIA_TEXT =
  `🌐 *Our Official Website & Social Media Pages*\n\n` +
  `• *Official Website:* https://mymercurydrycleaners.com/\n` +
  `• *Facebook Page:* https://www.facebook.com/mdcmahoba/\n` +
  `• *Instagram:* https://www.instagram.com/my_mercury_dry_cleaners/\n\n` +
  `आप हमारी वेबसाइट व Facebook/Instagram पेज पर हमारी सेवाएं, ग्राहक समीक्षाएं और लेटेस्ट अपडेट्स देख सकते हैं! ✨`;

const PRIVACY_TEXT =
  `🔒 *Gopniyata & Privacy Notice*\n\n` +
  `यह गोपनीय जानकारी (confidential information) है, मैं इसे शेयर नहीं कर सकती हूँ। 😊\n\n` +
  `मैं *My Mercury Dry Cleaners* की AI वर्चुअल असिस्टेंट *Aisha (आयशा)* हूँ। कपड़ों की ड्राई क्लीनिंग, स्टीम प्रेस, रेट लिस्ट या स्टोर लोकेशन से जुड़ी किसी भी जानकारी के लिए मैं आपकी पूरी मदद करने के लिए तैयार हूँ! ✨`;

const ESCALATION_TEXT =
  `🙏 *ग्राहक सहायता (Customer Support / Manager Desk)*\n\n` +
  `आपकी संतुष्टि ही हमारी सर्वोच्च प्राथमिकता है। किसी भी शिकायत, विशेष अनुरोध या सहायता के लिए हमारे मैनेजर डेस्क से सीधे संपर्क करें:\n\n` +
  `📞 कॉल / WhatsApp: *${SHOP_PHONE}*\n` +
  `📍 1st Floor, In front of Shukwari Bazar, Mahoba\n\n` +
  `हम तुरंत आपकी समस्या का उचित समाधान करेंगे।`;

const CLOSING_TEXT =
  `🙏✨ *My Mercury Dry Cleaners चुनने के लिए आपका हृदय से धन्यवाद!*\n\n` +
  `यदि आपको कपड़ों की ड्राई क्लीनिंग, स्टीम प्रेसिंग या होम पिकअप से संबंधित कोई अन्य सहायता चाहिए, तो हम सदैव आपकी सेवा में उपलब्ध हैं।\n\n` +
  `🌸 *आपका दिन शुभ और मंगलमय हो!* — आयशा (Aisha) 😊`;

const CLOSING_TRIGGERS = [
  "thank you", "thanks", "dhanyawad", "dhanyavad", "shukriya",
  "ok", "okay", "theek hai", "thik hai", "thik h", "accha", "achha", "achha h",
  "samajh gaya", "samajh gya", "samajh gye", "done", "got it", "bye", "alvida",
  "badhiya", "bahut achha", "bahut badhiya", "kripya", "shukran", "no thanks",
  "ok thanks", "theek hai thanks", "thik hai ji", "ok ji", "theek h ji"
];

// Load Dry Cleaning price list
let PRICE_DATA = {};
try {
  const rawPrices = fs.readFileSync(path.join(__dirname, "prices.json"), "utf-8").replace(/^\uFEFF/, '');
  PRICE_DATA = JSON.parse(rawPrices);
} catch (e) {
  console.error("Error loading prices.json:", e.message);
  PRICE_DATA = { Men: [], Women: [], Kids: [], Household: [], Institutional: [], Others: [] };
}

const ORDERED_CATEGORIES = [
  {
    key: "Women",
    icon: "👗",
    label: "👗 महिलाएं व ब्राइडल (Women — साड़ी, लहंगा, सूट, गाउन)",
    synonyms: ["women", "woman", "ladies", "lady", "mahila", "aurat", "female", "sadi", "saree", "lehenga", "bridal", "anarkali", "blouse", "kurti"]
  },
  {
    key: "Men",
    icon: "👔",
    label: "👔 पुरुष (Men — कोट, ब्लेज़र, सूट, शेरवानी, पैंट)",
    synonyms: ["men", "man", "gents", "gent", "purush", "male", "blazer", "coat", "suit", "sherwani", "kurta", "safari"]
  },
  {
    key: "Kids",
    icon: "👶",
    label: "👶 बच्चे (Kids — फ्रॉक, कोट, शेरवानी, लहंगे)",
    synonyms: ["kids", "kid", "bachhe", "bacha", "children", "child", "boy", "girl"]
  },
  {
    key: "Household",
    icon: "🛏️",
    label: "🛏️ घरेलू व विंटर (Household — कंबल, रज़ाई, चादर, पर्दे)",
    synonyms: ["household", "home", "gharelu", "kambal", "blanket", "quilt", "rajai", "curtain", "bedsheet"]
  },
  {
    key: "Institutional",
    icon: "🏥",
    label: "🏥 अन्य / इंस्टीट्यूशनल (Institutional — डॉक्टर कोट, वर्दी)",
    synonyms: ["institutional", "doctor", "uniform", "hospital", "hotel", "other", "others"]
  }
];

const CATEGORY_KEYS = ORDERED_CATEGORIES.map((c) => c.key);

function findCategory(input) {
  if (!input) return null;
  const clean = input.toLowerCase().trim();
  const num = parseInt(clean, 10);
  if (!isNaN(num) && num >= 1 && num <= ORDERED_CATEGORIES.length) {
    return ORDERED_CATEGORIES[num - 1].key;
  }
  for (const cat of ORDERED_CATEGORIES) {
    if (cat.key.toLowerCase() === clean) return cat.key;
    if (cat.synonyms.some((s) => clean === s || clean.includes(s))) return cat.key;
  }
  return null;
}

// ---------------------------------------------------------------------
// Live Billing Server Integration (CleanBill Pro — My Mercury Dry Cleaners)
// ---------------------------------------------------------------------
async function fetchBillingOrderStatus({ orderNo = "", phone = "", query = "" }) {
  const baseUrl = (process.env.BILLING_API_URL || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.BILLING_BOT_API_KEY || "").trim();
  if (!baseUrl || !apiKey) return { configured: false };
  try {
    const res = await axios.get(`${baseUrl}/api/bot/order-status`, {
      params: {
        ...(orderNo ? { order_no: orderNo } : {}),
        ...(phone ? { phone } : {}),
        ...(query ? { q: query } : {}),
      },
      headers: { "X-Bot-Api-Key": apiKey },
      timeout: 7000,
    });
    return { configured: true, ok: true, data: res.data };
  } catch (err) {
    console.warn("Billing API order-status error:", err?.response?.status || err.message);
    return { configured: true, ok: false, error: err?.response?.data?.error || err.message };
  }
}

async function fetchBillingPendingDues(phone) {
  const baseUrl = (process.env.BILLING_API_URL || "").trim().replace(/\/+$/, "");
  const apiKey = (process.env.BILLING_BOT_API_KEY || "").trim();
  if (!baseUrl || !apiKey) return { configured: false };
  try {
    const res = await axios.get(`${baseUrl}/api/bot/pending-dues`, {
      params: { phone },
      headers: { "X-Bot-Api-Key": apiKey },
      timeout: 7000,
    });
    return { configured: true, ok: true, data: res.data };
  } catch (err) {
    console.warn("Billing API pending-dues error:", err?.response?.status || err.message);
    return { configured: true, ok: false, error: err?.response?.data?.error || err.message };
  }
}

function extractOrderNoCandidate(text) {
  const m = String(text || "").match(/\b([A-Za-z]{1,3}-?\d{3,6})\b/);
  return m ? m[1].toUpperCase() : "";
}

const ORDER_STATUS_LOOKUP = {};

// ---------------------------------------------------------------------
// Session Management
// ---------------------------------------------------------------------
function getSession(phone) {
  if (!sessions.has(phone)) {
    sessions.set(phone, { step: "menu" });
  }
  return sessions.get(phone);
}

function resetSession(phone) {
  sessions.set(phone, { step: "menu" });
}

// ---------------------------------------------------------------------
// Fallback NLP & Garment Search
// ---------------------------------------------------------------------
const HINDI_MAP = {
  "साड़ी": "saree",
  "साडी": "saree",
  "लहंगा": "lehenga",
  "लहँगा": "lehenga",
  "कोट": "coat",
  "सूट": "suit",
  "ब्लेज़र": "blazer",
  "ब्लेजर": "blazer",
  "कंबल": "blanket",
  "कम्बल": "blanket",
  "रजाई": "blanket",
  "शर्ट": "shirt",
  "पैंट": "pant",
  "पेंट": "pant",
  "जींस": "jeans",
  "कुर्ता": "kurta",
  "शेरवानी": "sherwani",
  "पर्दा": "curtain",
  "पर्दे": "curtain",
  "चादर": "bed sheet"
};

const SYNONYMS = {
  coat: ["coat", "blazer"],
  kot: ["coat", "blazer"],
  blazer: ["blazer"],
  sari: ["saree"],
  saree: ["saree"],
  lahnga: ["lehenga"],
  lehnga: ["lehenga"],
  lehenga: ["lehenga"],
  kambal: ["blanket"],
  quilt: ["blanket"],
  rajai: ["blanket"],
  chadar: ["bed sheet"],
  bedsheet: ["bed sheet"],
  parda: ["curtain"],
  curtain: ["curtain"],
  sherwani: ["sherwani"],
  kurta: ["kurta"],
  pyjama: ["pajama"],
  pajama: ["pajama"],
  pant: ["pant", "jeans"],
  shirt: ["shirt"],
  jacket: ["jacket"],
  suit: ["suit"],
  blanket: ["blanket"]
};

const STOP_WORDS = new Set([
  "ka", "ki", "ke", "kya", "hai", "hain", "ko", "se", "me", "mein", "par",
  "rate", "rates", "price", "prices", "charge", "charges", "kitna", "kitne",
  "cost", "dry", "clean", "dryclean", "cleaning", "wash", "washing", "iron",
  "press", "please", "batao", "bataye", "bataiye", "bhaiya", "sir", "mam",
  "for", "the", "a", "an", "and", "in", "to", "do", "karo", "karna",
  "shop", "dukan", "dukaan", "on", "your", "aapki", "apki", "humari", "hamari", "at", "of", "is", "are"
]);

function normalizeInput(rawText) {
  let text = (rawText || "").trim();
  for (const [hindiWord, engWord] of Object.entries(HINDI_MAP)) {
    if (text.includes(hindiWord)) {
      text += " " + engWord;
    }
  }
  return text;
}

function searchGarment(rawQuery) {
  const normalized = normalizeInput(rawQuery).toLowerCase();
  const words = normalized
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOP_WORDS.has(w));

  if (words.length === 0) return [];

  let searchTerms = [];
  for (const w of words) {
    searchTerms.push(w);
    if (SYNONYMS[w]) searchTerms.push(...SYNONYMS[w]);
  }
  searchTerms = [...new Set(searchTerms)];

  const matched = [];
  for (const cat of CATEGORY_KEYS) {
    const items = PRICE_DATA[cat] || [];
    for (const item of items) {
      const gName = (item.garment || "").toLowerCase();
      let score = 0;
      for (const term of searchTerms) {
        if (gName === term) {
          score = Math.max(score, 100);
        } else if (new RegExp("\\b" + term + "\\b", "i").test(gName)) {
          score = Math.max(score, 80);
        } else if (gName.startsWith(term)) {
          score = Math.max(score, 60);
        } else if (gName.includes(term) && term.length > 3) {
          score = Math.max(score, 40);
        }
      }
      if (score > 0) {
        matched.push({ category: cat, garment: item.garment, price: item.price, score });
      }
    }
  }

  matched.sort((a, b) => b.score - a.score || a.price - b.price);

  // Deduplicate exact same garment name, category, and price
  const seen = new Set();
  const unique = [];
  for (const m of matched) {
    const key = `${m.garment.toLowerCase().trim()}_${m.category.toLowerCase().trim()}_${m.price}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(m);
    }
  }

  return unique.slice(0, 15);
}

function getGarmentEmoji(garmentName, category) {
  const g = (garmentName || "").toLowerCase();
  const c = (category || "").toLowerCase();
  if (g.includes("lehenga") || g.includes("saree") || g.includes("gown") || g.includes("anarkali") || g.includes("dupatta") || c === "women") {
    return "👗";
  }
  if (g.includes("blazer") || g.includes("coat") || g.includes("suit") || g.includes("sherwani") || g.includes("jacket") || g.includes("safari") || c === "men") {
    return "👔";
  }
  if (g.includes("blanket") || g.includes("kambal") || g.includes("quilt") || g.includes("rajai") || g.includes("sheet") || g.includes("curtain") || c === "household") {
    return "🛏️";
  }
  return "🏷️";
}

function formatMatches(matches) {
  const isBlanketQuery = matches.some((m) => /blanket|kambal/i.test(m.garment || ""));
  const { isActive } = getOfferStatus();

  if (isBlanketQuery && isActive) {
    return (
      `🛏️✨ *Blanket Dry Cleaning Rates (Upcoming Winter Offer):*\n\n` +
      `• *Single Bed Blanket (सिंगल कंबल):* ~₹250~ ➔ *₹200* (₹50 OFF ✨)\n` +
      `• *Double Bed Blanket (डबल कंबल):* ~₹350~ ➔ *₹300* (₹50 OFF ✨)\n` +
      `• *Heavy Double Bed Blanket (हैवी डबल कंबल):* ~₹400~ ➔ *₹350* (₹50 OFF ✨)\n\n` +
      `🎟️ *Coupon Code:* *WINTER50*\n` +
      `📅 *ऑफर वैलिडिटी:* 31 अक्टूबर 2026 तक सीमित!\n` +
      `✨ *सफाई:* 100% जर्म-फ्री डीप वूल केयर, सॉफ्ट फिनिश व डस्ट-प्रूफ पैकिंग\n\n` +
      `📍 *स्थान:* ${SHOP_ADDRESS_SHORT}\n` +
      `📞 *बुकिंग व होम पिकअप:* *${SHOP_PHONE}*`
    );
  }

  const firstEmoji = getGarmentEmoji(matches[0]?.garment, matches[0]?.category);
  if (matches.length === 1) {
    const m = matches[0];
    const priceText = m.price && m.price > 0 ? `₹${m.price}` : "रेट के लिए संपर्क करें";
    return (
      `${firstEmoji} *रेट विवरण (Price Details):*\n\n` +
      `• *${m.garment}* (${m.category}): *${priceText}*\n\n` +
      `📍 *स्थान:* ${SHOP_ADDRESS_SHORT}\n` +
      `📞 *बुकिंग व संपर्क:* ${SHOP_PHONE}`
    );
  }

  const validPrices = matches.filter((m) => m.price && m.price > 0).map((m) => m.price);
  const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : null;
  const maxPrice = validPrices.length > 0 ? Math.max(...validPrices) : null;
  const priceRange = (minPrice && maxPrice)
    ? (minPrice === maxPrice ? `(₹${minPrice})` : `(₹${minPrice} से ₹${maxPrice})`)
    : "";

  let text = `${firstEmoji}✨ *ड्राई क्लीनिंग रेट लिस्ट ${priceRange}:*\n\n`;
  matches.forEach((m) => {
    const emoji = getGarmentEmoji(m.garment, m.category);
    const priceText = m.price && m.price > 0 ? `₹${m.price}` : "संपर्क करें";
    text += `${emoji} *${m.garment}* (${m.category}): *${priceText}*\n`;
  });

  text += `\n📞 *दुकान पर संपर्क या होम पिकअप:* *${SHOP_PHONE}*`;
  return text.trim();
}

function handleLocalRules(phone, text, lower, session, customerName = "") {
  // 0. Special Offer Inquiry (Upcoming Winter Offer - 16 Oct to 31 Oct 2026)
  const offerKeywords = [
    "offer", "offers", "discount", "discounts", "coupon", "coupons", "promo",
    "promocode", "scheme", "chhut", "chut", "mm20", "winter50", "winter offer",
    "winter", "upcoming winter", "upcoming winter offer", "kambal offer", "blanket offer",
    "festive offer", "diwali offer", "special offer", "deal", "deals"
  ];
  if (offerKeywords.some((o) => lower.includes(o))) {
    recordEnquiry(phone, "Blanket Upcoming Winter Offer (₹50 OFF)", { rawQuery: text, customerName });
    return [getOfferMessage(), ...menuFooter()];
  }

  // 1. Delivery & Processing Turnaround Time (kitna time lagta hai / kab milega)
  const deliveryWords = [
    "kitna time", "kitne din", "kitna din", "kab tak", "kab milega",
    "delivery time", "kitne ghante", "urgent delivery", "tatkal", "turnaround",
    "ready kab", "kab ready", "kitna samay", "samay lagega", "time lagta", "time lagega"
  ];
  if (deliveryWords.some((w) => lower.includes(w))) {
    return [DELIVERY_TIME_TEXT, ...menuFooter()];
  }

  // 2. Garment Price Search FIRST (so questions like "lehenga prices on your shop" return prices)
  const matches = searchGarment(text);
  if (matches.length > 0) {
    recordEnquiry(phone, matches[0]?.garment, { rawQuery: text, customerName });
    return [formatMatches(matches), ...menuFooter()];
  }

  // 3. General rate inquiry (without specific garment match)
  const generalRateTriggers = ["rate", "rates", "price", "prices", "charge", "charges", "cost", "kitna"];
  if (generalRateTriggers.some((r) => lower.includes(r))) {
    recordEnquiry(phone, "ड्राई क्लीनिंग रेट लिस्ट", { rawQuery: text, customerName });
    session.step = "price_menu";
    return [
      "हमारे यहाँ सभी प्रकार के कपड़ों की ड्राई क्लीनिंग व स्टीम प्रेसिंग उपलब्ध है।\n\n" +
      priceCategoryMenuText()
    ];
  }

  // 4. Shop Opening / Closing Timings (Must be asking about shop operating hours)
  if (
    lower.includes("timing") || lower.includes("samay") ||
    lower.includes("kab khult") || lower.includes("kab khuleg") || lower.includes("kab band") ||
    lower.includes("khula hai") || lower.includes("khuli hai") || lower.includes("kholte") ||
    lower.includes("open") || lower.includes("close") || lower.includes("chhutti") ||
    lower.includes("working hour") || lower.includes("opening")
  ) {
    return [getShopTimingStatusMessage(), ...menuFooter()];
  }

  // 5. Location & Address (Must be asking for location/address/directions)
  const locationWords = [
    "location", "address", "pata", "kahan", "kaha", "kidhar", "map",
    "directions", "rasta", "kaise aaye", "kaise pahunche"
  ];
  const isDirectShopInquiry = lower === "shop" || lower === "dukan" || lower === "dukaan" || lower.includes("bus stand") || lower.includes("shukwari");
  if (locationWords.some((w) => lower.includes(w)) || isDirectShopInquiry) {
    return [SHOP_LOCATION_TEXT, ...menuFooter()];
  }

  // 6. Pickup & Delivery
  if (
    lower.includes("pickup") || lower.includes("pick up") || lower.includes("delivery") ||
    lower.includes("ghar se") || lower.includes("home delivery") || lower.includes("doorstep") ||
    lower.includes("mangwana") || lower.includes("bhejna")
  ) {
    return [PICKUP_DELIVERY_TEXT, ...menuFooter()];
  }

  // 7. General Services
  if (
    lower === "services" || lower === "service" || lower.includes("kya kya") ||
    lower.includes("facilities") || lower.includes("suvidha") || lower.includes("steam press") ||
    lower.includes("laundry") || lower.includes("roll press") || lower.includes("charak")
  ) {
    return [SERVICES_TEXT, ...menuFooter()];
  }

  // 8. Direct Category Inquiry (e.g. user types "women", "ladies", "men", "kids", "kambal")
  const directCat = findCategory(text);
  if (directCat) {
    const listResult = categoryPriceListText(directCat);
    const listMessages = Array.isArray(listResult) ? listResult : [listResult];
    return [...listMessages, ...menuFooter()];
  }

  return [
    "क्षमा करें, मुझे यह समझ नहीं आया। 😊\n\n" +
    "कृपया नीचे दिए गए मेन्यू में से कोई नंबर (1-7) चुनें, या किसी कपड़े का नाम (उदा. *saree*, *lehenga*, *blazer*, *blanket*) लिखकर रेट पूछें:",
    ...greetingAndMenu()
  ];
}

// ---------------------------------------------------------------------
// Main Message Handler (Async with AI + Local Fallback)
// ---------------------------------------------------------------------
async function handleMessage(phone, rawText, metadata = {}) {
  const customerName = metadata.customerName || "";
  const text = (rawText || "").trim();
  const lower = text.toLowerCase();
  const session = getSession(phone);

  // 1. Critical safety escalation triggers
  const escalationTriggers = [
    "damage", "torn", "kharaab", "kharab", "jala", "burnt", "color fade",
    "rang chhut", "refund", "paisa wapas", "police", "court", "case",
    "complaint", "shikayat", "chor", "fraud", "manager"
  ];
  if (escalationTriggers.some((t) => lower.includes(t))) {
    resetSession(phone);
    resolveEnquiry(phone);
    return [ESCALATION_TEXT, ...menuFooter()];
  }

  // 1b. Privacy & Owner Information Protection
  const privacyTriggers = [
    "amit", "gupta", "owner", "malik", "malkin", "kiski dukan", "kiska h",
    "kiske h", "personal detail", "personal info", "confidential", "kiska shop"
  ];
  if (privacyTriggers.some((p) => lower.includes(p))) {
    return [PRIVACY_TEXT, ...menuFooter()];
  }

  // 1c. Official Website & Social Media Page Links (Website, Facebook & Instagram)
  const socialTriggers = [
    "facebook", "fb page", "instagram", "insta", "social media", "website", "site", "web link"
  ];
  if (socialTriggers.some((s) => lower.includes(s))) {
    return [SOCIAL_MEDIA_TEXT, ...menuFooter()];
  }

  // 1d. Order Status Inquiry (Live Billing Lookup + Bill Number fallback)
  const orderTriggers = [
    "order status", "bill status", "order check", "bill check", "ready hua",
    "ready hue", "ready ho gaye", "kapde ready", "status bataye", "status batao",
    "bill no", "order no", "bill number", "order number"
  ];
  const directOrd1d = extractOrderNoCandidate(text);
  if (orderTriggers.some((o) => lower.includes(o))) {
    resolveEnquiry(phone);
    if (directOrd1d) {
      const live = await fetchBillingOrderStatus({ orderNo: directOrd1d, query: text });
      if (live.configured && live.ok && live.data?.reply_text) {
        return [live.data.reply_text, ...menuFooter()];
      }
    }
    const liveByPhone = await fetchBillingOrderStatus({ phone, query: text });
    if (liveByPhone.configured && liveByPhone.ok && liveByPhone.data?.found && liveByPhone.data?.reply_text) {
      return [liveByPhone.data.reply_text, ...menuFooter()];
    }
    session.step = "awaiting_order_number";
    return [
      "📦 *Order / Bill Status Check*\n\n" +
      "कृपया अपना *Bill Number* या *Order Number* (उदा. *A33794* या *CB-1001*) लिखकर भेजें!\n" +
      "👉 या सिर्फ *MY* लिखें — मैं आपके इस WhatsApp नंबर से आपके सभी आर्डर चेक कर दूँगी! 😊"
    ];
  }

  // 1e. Shop Timings & Real-Time Open / Closed Inquiries
  const timingTriggers = [
    "timing", "timings", "samay", "working hour", "working hours",
    "kab khult", "kab khuleg", "kab band", "band hoti", "band hoga", "band h", "band hai",
    "khula hai", "khuli hai", "khula h", "khuli h", "khula rhega", "khuli rhegi",
    "kholte", "chhutti", "holiday", "open hai", "open h", "open now",
    "open or not", "is shop open", "is it open", "shop open", "store open",
    "closed hai", "band toh nahi", "abhi aa sakte", "open kab"
  ];
  if (timingTriggers.some((k) => lower.includes(k))) {
    return [getShopTimingStatusMessage(), ...menuFooter()];
  }

  // 1f. Special Offers & Discount Coupon (Upcoming Winter Offer - 16 Oct to 31 Oct 2026)
  const offerTriggers = [
    "offer", "offers", "discount", "discounts", "coupon", "coupons", "promo",
    "promocode", "scheme", "chhut", "chut", "mm20", "winter50", "winter offer",
    "winter", "upcoming winter", "upcoming winter offer", "kambal offer", "blanket offer",
    "festive offer", "diwali offer", "special offer", "deal", "deals"
  ];
  if (offerTriggers.some((o) => lower.includes(o))) {
    recordEnquiry(phone, "Blanket Upcoming Winter Offer (₹50 OFF)", { rawQuery: text, customerName });
    return [getOfferMessage(), ...menuFooter()];
  }

  // 2a. Explicit Cancel / Stop (Customer says they don't want service)
  const isExplicitCancel = [
    "cancel", "stop", "nahi chahiye", "nahi lena", "mat bhejo", "zarurat nahi"
  ].some((c) => lower === c || lower.includes("nahi chahiye"));

  if (isExplicitCancel) {
    resetSession(phone);
    resolveEnquiry(phone);
    return [
      "जी ठीक है, हमने आपका अनुरोध नोट कर लिया है। यदि भविष्य में कपड़ों की ड्राई क्लीनिंग या स्टीम प्रेसिंग की आवश्यकता हो, तो हम सदैव आपकी सेवा में उपलब्ध हैं! 😊",
      ...menuFooter()
    ];
  }

  // 2b. Customer Friendly Acknowledgement / Wrap-up (e.g. "ok", "theek hai", "thanks", "dhanyawad")
  // Note: We do NOT cancel the pending reminder on casual "ok/thanks" so customer gets friendly follow-up
  if (
    CLOSING_TRIGGERS.includes(lower) ||
    lower === "ok thanks" ||
    lower === "ok thank you" ||
    lower === "theek hai thanks" ||
    lower === "thik h bhaiya" ||
    lower === "thik hai bhaiya" ||
    lower.startsWith("thank") ||
    lower.startsWith("dhanya")
  ) {
    resetSession(phone);
    return [CLOSING_TEXT];
  }

  // 3. Greetings & Menu triggers (Always resets to main menu)
  const greetingTriggers = [
    "hi", "hello", "hey", "hlo", "namaste", "namaskar", "pranam",
    "radhe radhe", "ram ram", "start", "menu", "help", "madad",
    "shuru", "aisha", "sunona"
  ];
  if (greetingTriggers.includes(lower) || lower === "0") {
    resetSession(phone);
    return greetingAndMenu();
  }

  // 4. Active Sub-Step Handling (Must run before top-level numbered choices)
  if (session.step === "price_menu") {
    const matchedCategory = findCategory(text);
    if (matchedCategory) {
      session.step = "menu";
      recordEnquiry(phone, `${matchedCategory} ड्राई क्लीनिंग`, { rawQuery: text, customerName });
      const listResult = categoryPriceListText(matchedCategory);
      const listMessages = Array.isArray(listResult) ? listResult : [listResult];
      return [...listMessages, ...menuFooter()];
    }
  }

  if (session.step === "awaiting_order_number") {
    const inputClean = text.trim();
    const isMyOrders = /^(my|mera|mere|status|all|check|haan|yes)$/i.test(inputClean);
    const orderNumber = isMyOrders ? "" : (extractOrderNoCandidate(inputClean) || inputClean.toUpperCase());
    resetSession(phone);

    const live = await fetchBillingOrderStatus(
      isMyOrders ? { phone } : { orderNo: orderNumber, phone, query: inputClean }
    );
    if (live.configured && live.ok && live.data?.reply_text) {
      return [live.data.reply_text, ...menuFooter()];
    }

    const status = ORDER_STATUS_LOOKUP[orderNumber];
    if (status) {
      return [
        `📦 *Order ${orderNumber} Status:*\n\n✅ ${status}\n\n📍 ${SHOP_NAME}, Mahoba\n📞 संपर्क: ${SHOP_PHONE}`,
        ...menuFooter()
      ];
    }
    return [
      `📦 *Order ${orderNumber || "Status"}:*\n\n` +
      (live.configured
        ? `अभी हमारा बिलिंग कंप्यूटर ऑफलाइन/कनेक्ट नहीं हो पा रहा है। कृपया कुछ देर बाद प्रयास करें या सीधे कॉल करें: *${SHOP_PHONE}*`
        : `हमने आपका आर्डर नंबर नोट कर लिया है। हमारी टीम तुरंत आपके आर्डर की स्थिति चेक कर आपको अपडेट करेगी।\n\n📞 तत्काल जानकारी के लिए सीधे कॉल भी कर सकते हैं: *${SHOP_PHONE}*`),
      ...menuFooter()
    ];
  }

  // 5. Main Numbered Menu Choices (1-8)
  if (text === "1") return [getShopTimingStatusMessage(), ...menuFooter()];
  if (text === "2") return [SHOP_LOCATION_TEXT, ...menuFooter()];
  if (text === "3") return [SERVICES_TEXT, ...menuFooter()];
  if (text === "4") {
    session.step = "price_menu";
    return [priceCategoryMenuText()];
  }
  if (text === "5") return [PICKUP_DELIVERY_TEXT, ...menuFooter()];
  if (text === "6") {
    session.step = "awaiting_order_number";
    return [
      "📦 *आर्डर स्टेटस चेक (Order Status)*\n\n" +
      "कृपया अपना *Order Number* या *Bill Number* टाइप करके भेजें (उदा. *A33794* या *CB-1001*)\n" +
      "👉 या सिर्फ *MY* लिखकर भेजें — मैं आपके इस WhatsApp नंबर से आपके सभी आर्डर चेक कर दूँगी!"
    ];
  }
  if (text === "7") return [ESCALATION_TEXT, ...menuFooter()];
  if (text === "8") {
    recordEnquiry(phone, "Blanket Upcoming Winter Offer (₹50 OFF)", { rawQuery: text, customerName });
    return [getOfferMessage(), ...menuFooter()];
  }

  // 5b. Direct Order Number / Balance Due Check (Live Billing API before generic LLM)
  const directOrderNo = extractOrderNoCandidate(text);
  const asksBalance = /(balance|pending|due|baki|baaki|kitna paisa|udhar)/i.test(lower);
  if (asksBalance && !directOrderNo) {
    const dueRes = await fetchBillingPendingDues(phone);
    if (dueRes.configured && dueRes.ok && dueRes.data?.reply_text) {
      return [dueRes.data.reply_text, ...menuFooter()];
    }
  }
  if (directOrderNo) {
    const live = await fetchBillingOrderStatus({ orderNo: directOrderNo, query: text });
    if (live.configured && live.ok && live.data?.reply_text) {
      return [live.data.reply_text, ...menuFooter()];
    }
  }

  // 5. Intelligent AI Response (Gemini 2.0 Flash / Groq Llama 3.3)
  try {
    const aiReply = await generateSmartReply(text);
    if (aiReply && aiReply.trim()) {
      // Record customer inquiry if question was about prices, garments or dry cleaning
      const priceKeywords = [
        "rate", "price", "kitna", "dry clean", "saaf", "dhulai", "cost", "charge",
        "kambal", "saree", "coat", "blazer", "lehenga", "suit", "jacket", "curtain", "parda", "sofa", "carpet", "daag", "stain", "delivery", "pickup", "urgent", "iron", "press"
      ];
      if (priceKeywords.some((k) => lower.includes(k))) {
        const matches = searchGarment(text);
        const itemName = matches.length > 0 ? matches[0].garment : "ड्राई क्लीनिंग";
        recordEnquiry(phone, itemName, { rawQuery: text, customerName });
      }
      return [aiReply.trim()];
    }
  } catch (err) {
    console.warn("AI generation note:", err.message);
  }

  // 6. Seamless Local NLP & Garment Search fallback
  return handleLocalRules(phone, text, lower, session, customerName);
}

// ---------------------------------------------------------------------
// Menu Text Helpers
// ---------------------------------------------------------------------
function menuFooter() {
  return ["मेन मेन्यू के लिए कभी भी *Menu* लिखकर भेजें। — आयशा (Aisha) 😊"];
}

function greetingAndMenu() {
  return [
    `🙏 नमस्ते! आपका स्वागत है *${SHOP_NAME}*, Mahoba (Since 1980 — 46+ वर्षों का अटूट विश्वास ✨) में।\n\n` +
    `मैं आपकी डिजिटल असिस्टेंट *आयशा (Aisha)* हूँ। बताइए, आज मैं आपकी क्या सहायता कर सकती हूँ?\n\n` +
    `1️⃣ 🕒 दुकान का समय (Shop Timings)\n` +
    `2️⃣ 📍 दुकान का पता व मैप (Location & Map)\n` +
    `3️⃣ 🧺 हमारी सेवाएं (Our Services)\n` +
    `4️⃣ 💰 रेट लिस्ट (Price List)\n` +
    `5️⃣ 🚚 होम पिकअप व डिलीवरी (Doorstep Pickup)\n` +
    `6️⃣ 📦 आर्डर स्टेटस (Check Order Status)\n` +
    `7️⃣ 📞 मैनेजर डेस्क (Contact Manager Desk)\n` +
    `8️⃣ 🎁 ऑफर्स व डिस्काउंट (Offers & Discounts)\n\n` +
    `💡 *सुझाव:* आप सीधे किसी भी कपड़े का नाम (उदा. *"saree"*, *"lehenga"*, *"blazer"*, *"kambal"*) या अपना कोई भी सवाल पूछ सकते हैं!`
  ];
}

function priceCategoryMenuText() {
  let text = "💰 *रेट लिस्ट — Dry Cleaning Price List*\n\nकैटेगरी देखने के लिए नंबर (1-5) या नाम चुनें:\n\n";
  ORDERED_CATEGORIES.forEach((cat, i) => {
    text += `${i + 1}️⃣ ${cat.label}\n`;
  });
  text += "\n💡 *या सीधे किसी कपड़े का नाम टाइप करें* (उदा. *saree*, *lehenga*, *blazer*, *blanket*).";
  return text;
}

function categoryPriceListText(category) {
  const items = PRICE_DATA[category] || [];
  const catObj = ORDERED_CATEGORIES.find((c) => c.key === category);
  const icon = catObj ? catObj.icon : "🏷️";
  const label = catObj ? catObj.label : category;
  const MAX_ITEMS_PER_MESSAGE = 25;
  const lines = items.map((item) => {
    const priceText = item.price && item.price > 0 ? `₹${item.price}` : "संपर्क करें";
    return `${icon} *${item.garment}*: *${priceText}*`;
  });

  if (lines.length <= MAX_ITEMS_PER_MESSAGE) {
    return `💰 *${label} — रेट लिस्ट*\n\n${lines.join("\n")}\n\n📞 *दुकान पर संपर्क या होम पिकअप:* *${SHOP_PHONE}*`;
  }

  const chunks = [];
  for (let i = 0; i < lines.length; i += MAX_ITEMS_PER_MESSAGE) {
    chunks.push(lines.slice(i, i + MAX_ITEMS_PER_MESSAGE));
  }
  return chunks.map((chunk, idx) => {
    const header = `💰 *${label} — रेट लिस्ट* (${idx + 1}/${chunks.length})`;
    return `${header}\n\n${chunk.join("\n")}\n\n📞 *दुकान पर संपर्क या होम पिकअप:* *${SHOP_PHONE}*`;
  });
}

module.exports = {
  handleMessage,
  searchGarment,
  SHOP_NAME,
  SHOP_PHONE,
  AI_PHONE,
  SHOP_TIMING_TEXT,
  SHOP_LOCATION_TEXT
};
