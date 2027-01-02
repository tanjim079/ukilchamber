import { useLanguage } from "../contexts/LanguageContext";
import { areaName } from "../data/specializations";

// (stored text) => the practice area in the language of the page
export const useAreaName = () => {
  const { language } = useLanguage();
  return (text) => areaName(text, language);
};
