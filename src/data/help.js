import { searchText } from "./specializations";

// How the website works: one text for the FAQ, the help center and the assistant's "Website help".
// Only what really works, and no step that somebody still has to do by hand is called done.
//   to     the page where it is done
//   words  what people call it; used by findHelp
export const TOPICS = ["booking", "chat", "payment", "account"];
export const HELP = [
  {
    id: "find", topic: "booking", to: "/lawyers",
    q: { en: "How do I find a lawyer?", bn: "কীভাবে আইনজীবী খুঁজব?" },
    a: { en: "Open “Find a Lawyer”. Search by name, practice area or bar number, and use the filters for practice area, experience and fee. Lawyers write their own profiles. An admin approves a profile before it appears, but we have not verified the details in it.",
      bn: "“আইনজীবী খুঁজুন” পাতা খুলুন। নাম, কাজের ক্ষেত্র বা বার নম্বর দিয়ে খুঁজুন। কাজের ক্ষেত্র, অভিজ্ঞতা ও ফি দিয়ে ফিল্টার করতে পারেন। আইনজীবীরা নিজেরাই প্রোফাইল লেখেন। একজন অ্যাডমিন অনুমোদন করলে প্রোফাইল দেখা যায়, তবে ভেতরের তথ্য আমরা যাচাই করিনি।" },
    words: /find|search|filter|choose|khuj|খুঁজ|খোঁজ|ফিল্টার|বাছাই/,
  },
  {
    id: "book", topic: "booking", to: "/lawyers",
    q: { en: "How do I book a consultation with a lawyer?", bn: "কীভাবে আইনজীবীর পরামর্শ বুক করব?" },
    a: { en: "Sign in as a client, open a lawyer’s profile and choose “Book Consultation”. Pick a date and a free time, then pay now or later. Your booking and its status appear in your profile. A booking that is not paid expires 3 hours after you made it, or at the appointment if that is sooner.",
      bn: "ক্লায়েন্ট হিসেবে লগইন করে আইনজীবীর প্রোফাইল খুলুন এবং পরামর্শ বুক করুন। তারিখ ও ফাঁকা সময় বেছে নিন, তারপর এখনই বা পরে পেমেন্ট করুন। বুকিং ও তার অবস্থা আপনার প্রোফাইলে দেখা যাবে। পেমেন্ট না হলে বুকিং করার ৩ ঘণ্টা পরে বুকিংয়ের মেয়াদ শেষ হয়। অ্যাপয়েন্টমেন্ট তার আগে হলে তখনই শেষ হয়।" },
    words: /\bbook|appointment|consultation|বুক|অ্যাপয়েন্টমেন্ট|এপয়েন্টমেন্ট|পরামর্শ/,
  },
  {
    id: "after-booking", topic: "booking", to: "/profile",
    q: { en: "What happens after I book?", bn: "বুকিংয়ের পরে কী হয়?" },
    a: { en: "The lawyer accepts or rejects the booking, and you get a notification. The booking is confirmed when the lawyer has accepted it and the payment is verified. If a paid booking is rejected, an admin reviews a refund.",
      bn: "আইনজীবী বুকিং গ্রহণ করেন বা করেন না, আর আপনি নোটিফিকেশন পান। আইনজীবী গ্রহণ করলে এবং পেমেন্ট যাচাই হলে বুকিং নিশ্চিত হয়। পেমেন্ট করা বুকিং গ্রহণ না হলে একজন অ্যাডমিন রিফান্ডের বিষয়টি দেখেন।" },
    words: /after.*book|accept|reject|confirm|status of.*booking|booking status|বুকিংয়ের পর|গ্রহণ|নিশ্চিত|বুকিংয়ের অবস্থা/,
  },
  {
    id: "reschedule", topic: "booking", to: "/profile",
    q: { en: "How can I change the time of my appointment?", bn: "অ্যাপয়েন্টমেন্টের সময় কীভাবে বদলাব?" },
    a: { en: "Once the lawyer has accepted the booking, and before it starts, open it in your profile and ask for another time. The lawyer decides. Until then the old time stays valid.",
      bn: "আইনজীবী বুকিং গ্রহণ করার পরে এবং শুরু হওয়ার আগে আপনার প্রোফাইলে বুকিংটি খুলে অন্য সময়ের অনুরোধ করুন। আইনজীবী সিদ্ধান্ত নেন। তার আগে পুরোনো সময়ই ঠিক থাকে।" },
    words: /reschedul|(change|another|other|different|move).*(time|date|appointment)|সময়.*(বদল|পরিবর্তন)|তারিখ.*(বদল|পরিবর্তন)|অন্য সময়/,
  },
  {
    id: "cancel", topic: "booking", to: "/profile",
    q: { en: "Can I cancel a booking, and do I get my money back?", bn: "বুকিং বাতিল করা যায়? টাকা ফেরত পাব?" },
    a: { en: "You can cancel an unpaid booking in your profile. For a paid booking you ask for a cancellation there, and an admin decides about the cancellation and the refund. A refund is not automatic, and we cannot promise an amount or a date.",
      bn: "পেমেন্ট হয়নি এমন বুকিং আপনার প্রোফাইল থেকে বাতিল করতে পারেন। পেমেন্ট হয়ে গেলে সেখানে বাতিলের অনুরোধ করুন। বাতিল ও রিফান্ডের সিদ্ধান্ত একজন অ্যাডমিন নেন। রিফান্ড নিজে থেকে হয় না, আর আমরা পরিমাণ বা তারিখের নিশ্চয়তা দিতে পারি না।" },
    words: /cancel|refund|money back|বাতিল|রিফান্ড|টাকা ফেরত|ফেরত/,
  },
  {
    id: "chat", topic: "chat", to: "/messages",
    q: { en: "How does the chat with a lawyer work?", bn: "আইনজীবীর সঙ্গে চ্যাট কীভাবে কাজ করে?" },
    a: { en: "Each booking has its own chat. Writing opens when the lawyer has accepted the booking and the payment is verified, and ends 7 days after the lawyer marks the consultation as completed. After that you can still read it. While a refund is being reviewed the chat is paused, and after a partial refund an admin decides whether writing goes on.",
      bn: "প্রতিটি বুকিংয়ের আলাদা চ্যাট আছে। আইনজীবী বুকিং গ্রহণ করলে এবং পেমেন্ট যাচাই হলে লেখা যায়। আইনজীবী পরামর্শ সম্পন্ন চিহ্নিত করার ৭ দিন পরে লেখা বন্ধ হয়, তবে পড়া যায়। রিফান্ড যাচাইয়ের সময় চ্যাট থেমে থাকে। আংশিক রিফান্ডের পরে লেখা চলবে কি না, একজন অ্যাডমিন ঠিক করেন।" },
    words: /\bchat|messag|talk to.*lawyer|চ্যাট|মেসেজ|ম্যাসেজ|বার্তা/,
  },
  {
    id: "files", topic: "chat", to: "/messages",
    q: { en: "Can I send documents to the lawyer?", bn: "আইনজীবীকে ডকুমেন্ট পাঠানো যায়?" },
    a: { en: "Yes, in the chat of your booking: PDF, JPG, PNG and Word files up to 10 MB. Only you and the lawyer of that booking can open them on the website. Files are not checked for viruses, so open only what you expect.",
      bn: "হ্যাঁ, বুকিংয়ের চ্যাটে পাঠানো যায়: PDF, JPG, PNG ও Word ফাইল, সর্বোচ্চ ১০ MB। ওয়েবসাইটে শুধু আপনি ও ওই বুকিংয়ের আইনজীবী ফাইলটি খুলতে পারেন। ফাইলে ভাইরাস আছে কি না দেখা হয় না, তাই প্রত্যাশিত ফাইলই খুলুন।" },
    words: /\bfile|document|upload|attach|ফাইল|ডকুমেন্ট|নথি|কাগজ/,
  },
  {
    id: "pay", topic: "payment", to: "/profile",
    q: { en: "How do I pay?", bn: "পেমেন্ট কীভাবে করব?" },
    a: { en: "You pay online through SSLCommerz; its page shows the cards and mobile wallets you can use. We never ask for your card number, PIN or one-time code. If you chose to pay later, open the booking in your profile.",
      bn: "অনলাইনে SSLCommerz-এর মাধ্যমে পেমেন্ট করতে হয়। কোন কার্ড ও মোবাইল ওয়ালেট চলবে, তা তাদের পাতায় দেখা যায়। আমরা কখনও কার্ড নম্বর, পিন বা OTP চাই না। পরে পেমেন্ট করতে চাইলে প্রোফাইল থেকে বুকিংটি খুলুন।" },
    words: /\bpay\b|\bpaying|payment method|card|bkash|nagad|wallet|পেমেন্ট কীভাবে|কার্ড|বিকাশ|নগদ|টাকা দি|টাকা দে/,
  },
  {
    id: "pay-status", topic: "payment", to: "/my-payments",
    q: { en: "Where do I see whether my payment arrived?", bn: "পেমেন্ট হয়েছে কি না কোথায় দেখব?" },
    a: { en: "Open “My payments” in your profile. A payment counts only after we have checked it with the payment service, which can take a while. If money left your account and the booking still shows as unpaid, do not pay again; write to us.",
      bn: "আপনার প্রোফাইলে পেমেন্টের পাতা খুলুন। পেমেন্ট সেবার সঙ্গে মিলিয়ে দেখার পরেই পেমেন্ট গণ্য হয়, এতে কিছু সময় লাগতে পারে। টাকা কেটে নেওয়ার পরেও বুকিং অপরিশোধিত দেখালে আবার পেমেন্ট করবেন না, আমাদের লিখুন।" },
    words: /(payment|paid|money).*(status|arriv|receiv|check|see|deduct)|receipt|পেমেন্ট.*(হয়েছে|অবস্থা|দেখ)|রসিদ|টাকা কেটে/,
  },
  {
    id: "fee", topic: "payment", to: "/lawyers",
    q: { en: "How much does a consultation cost?", bn: "পরামর্শের ফি কত?" },
    a: { en: "Each lawyer sets their own fee, and you see it on the profile and before you book. If it says that the fee is not available, that lawyer cannot be booked online yet.",
      bn: "প্রত্যেক আইনজীবী নিজের ফি ঠিক করেন। প্রোফাইলে এবং বুক করার আগে ফি দেখা যায়। “ফি জানানো হয়নি” লেখা থাকলে সেই আইনজীবীকে এখনও অনলাইনে বুক করা যায় না।" },
    words: /\bfees?\b|cost|price|how much|ফি\b|ফি |খরচ|কত টাকা/,
  },
  {
    id: "password", topic: "account", to: "/forgot-password",
    q: { en: "I forgot my password. What now?", bn: "পাসওয়ার্ড ভুলে গেছি। কী করব?" },
    a: { en: "Choose “Forgot password?” on the login page and enter your email address. Open the link from the email in the same browser and choose a new password.",
      bn: "লগইন পাতায় পাসওয়ার্ড ভুলে যাওয়ার লিংকে গিয়ে ইমেইল ঠিকানা দিন। ইমেইলে পাওয়া লিংক একই ব্রাউজারে খুলে নতুন পাসওয়ার্ড দিন।" },
    words: /password|log ?in|sign ?in|পাসওয়ার্ড|লগইন|লগ ইন/,
  },
  {
    id: "delete", topic: "account", to: "/account/delete",
    q: { en: "How do I delete my account?", bn: "অ্যাকাউন্ট কীভাবে মুছব?" },
    a: { en: "Sign in, open your profile and choose “Delete my account”. That sends a request, which an admin reviews. Nothing is deleted automatically, and open bookings, payments and refunds must be finished first. You can withdraw the request until the account is really deleted.",
      bn: "লগইন করে প্রোফাইল থেকে “আমার অ্যাকাউন্ট মুছুন” বেছে নিন। এতে একটি অনুরোধ যায়, যা একজন অ্যাডমিন দেখেন। নিজে থেকে কিছু মোছা হয় না। চলমান বুকিং, পেমেন্ট ও রিফান্ড আগে শেষ হতে হয়। অ্যাকাউন্ট সত্যিই মোছার আগ পর্যন্ত অনুরোধ ফিরিয়ে নিতে পারবেন।" },
    words: /(delete|remove|close).*(account|profile)|account.*delet|অ্যাকাউন্ট.*(মুছ|মোছ|ডিলিট|বন্ধ)|একাউন্ট.*(মুছ|মোছ|ডিলিট|বন্ধ)/,
  },
  {
    id: "privacy", topic: "account", to: "/profile",
    q: { en: "Who can see my information?", bn: "আমার তথ্য কে দেখতে পারেন?" },
    a: { en: "The lawyer of a booking sees your name, the booking and what you send in its chat. Your email address, phone number and location are not shown to lawyers. Admins see names and bookings; the admin pages show no chats and no documents.",
      bn: "বুকিংয়ের আইনজীবী আপনার নাম, বুকিং এবং সেই চ্যাটে পাঠানো লেখা ও ফাইল দেখেন। আপনার ইমেইল, ফোন নম্বর ও ঠিকানা আইনজীবীকে দেখানো হয় না। অ্যাডমিন নাম ও বুকিং দেখেন। অ্যাডমিনের পাতায় চ্যাট বা ডকুমেন্ট দেখানো হয় না।" },
    words: /privacy|private|secure|who can see|my (data|information)|গোপন|নিরাপ|আমার তথ্য/,
  },
  {
    id: "contact", topic: "account", to: "/contact",
    q: { en: "How do I reach the team of the website?", bn: "ওয়েবসাইটের টিমের সঙ্গে কীভাবে যোগাযোগ করব?" },
    a: { en: "The contact page has our email address, phone number and a form. Please do not write details of a legal case there; talk about those with a lawyer.",
      bn: "যোগাযোগের পাতায় ইমেইল, ফোন নম্বর ও একটি ফর্ম আছে। সেখানে মামলার বিস্তারিত লিখবেন না, তা আইনজীবীকে বলুন।" },
    words: /contact|support|help ?line|call you|email you|complain|যোগাযোগ|হেল্পলাইন|অভিযোগ/,
  },
];

// Longest match first: "cancel my booking" is about cancelling, not about how to book.
const ORDER = ["delete", "password", "reschedule", "cancel", "pay-status", "after-booking", "files", "privacy", "fee", "pay", "chat", "contact", "find", "book"];

// searchText writes ড় as two characters, so the patterns have to as well.
const WORDS = Object.fromEntries(HELP.map((h) => [h.id, new RegExp(h.words.source.normalize("NFC"))]));

// The answers of one question, best first, at most two. Empty when nothing fits: then the page says so.
export function findHelp(question) {
  const text = searchText(question);
  const same = HELP.find((h) => Object.values(h.q).some((q) => searchText(q) === text));
  if (same) return [same];
  const hits = ORDER.filter((id) => WORDS[id].test(text));
  // The general ones would only repeat what a more exact answer says.
  const exact = hits.filter((id) => !["book", "chat", "find"].includes(id));
  return (exact.length ? exact : hits).slice(0, 2).map((id) => HELP.find((h) => h.id === id));
}
