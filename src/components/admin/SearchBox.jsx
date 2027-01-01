import { useState } from "react";
import { useTranslation } from "../../hooks/useTranslation";

// Searches when submitted, so typing does not send a request per letter.
const SearchBox = ({ value, placeholder, onSearch }) => {
  const { t } = useTranslation();
  const [text, setText] = useState(value);

  return (
    <form role="search" className="flex gap-2 w-full sm:w-auto" onSubmit={(e) => { e.preventDefault(); onSearch(text.trim()); }}>
      <input
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="border rounded-md px-3 py-2 min-w-0 flex-1 sm:w-64"
      />
      <button type="submit" className="px-4 py-2 rounded-md bg-blue-600 text-white hover:bg-blue-700">{t("search")}</button>
    </form>
  );
};

export default SearchBox;
