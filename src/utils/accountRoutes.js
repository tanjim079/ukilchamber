// Where each role starts. The role comes from the database (my_account), never from
// the sign-up data, which every user can edit.
const HOMES = {
  super_admin: "/admin/dashboard",
  admin: "/admin/dashboard",
  lawyer: "/dashboard",
  client: "/lawyers",
};

// Without a profile there is no role yet, so finish that first.
export const homeFor = (role) => HOMES[role] || "/complete-profile";

// Only pages of this site. "//other.example" would leave it.
export const safePath = (path) =>
  typeof path === "string" && /^\/(?![/\\])/.test(path) ? path : null;
