// Public contact details of the website. Shown on every contact page, so there is one place to change them.
export const CONTACT = {
  email: "ukilchambers@gmail.com",
  phone: "+880 1609-812584",
  address: { en: "Rajshahi 6204, Bangladesh", bn: "রাজশাহী ৬২০৪, বাংলাদেশ" },
  facebook: "https://www.facebook.com/profile.php?id=61573513772371",
};
export const phoneLink = `tel:${CONTACT.phone.replace(/[^\d+]/g, "")}`;
