// Profiles have no pictures yet: the first letters of the name instead of a stranger's photo
const LawyerPicture = ({ lawyer, className = "w-24 h-24 text-2xl" }) => {
  const letters = [lawyer?.first_name, lawyer?.last_name].map((n) => Array.from((n || "").trim())[0] || "").join("");
  return <div aria-hidden="true" className={`shrink-0 rounded-full bg-blue-100 text-blue-800 font-semibold flex items-center justify-center ${className}`}>{letters || "?"}</div>;
};

export default LawyerPicture;
