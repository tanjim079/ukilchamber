// Keep recent context bounded for free-tier requests. Do not send source URLs or UI state.
function excerpt(text, limit) {
  const chars = Array.from(text);
  return chars.length <= limit ? text : chars.slice(0, limit - 1).join('') + '…';
}

export function recentHistory(turns) {
  return turns.slice(-4).map(({ question, answer, sources }) => ({
    question: excerpt(question, 360),
    answer: excerpt(answer, 500),
    sections: [...new Set(sources.map((s) => s.number))],
  }));
}
