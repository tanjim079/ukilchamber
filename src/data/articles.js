// Legal articles shown on the website. An article may be added only after a qualified lawyer has
// reviewed it, with who reviewed it and when. Articles without that are not shown (isReviewed).
// The ten earlier ones had no source and no review; they are kept for that review outside the website.
//   { id, category, date, title: { en, bn }, content: { en, bn },
//     sources: [{ title, url }], review: { by, on: "YYYY-MM-DD" } }
export const isReviewed = (item) => !!item?.review?.by && /^\d{4}-\d\d-\d\d$/.test(item.review.on || "") && item.sources?.length > 0;
const articles = [];
export default articles.filter(isReviewed);
