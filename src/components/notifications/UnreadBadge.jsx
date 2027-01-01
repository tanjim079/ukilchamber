const UnreadBadge = ({ count }) =>
  count > 0 && (
    <span aria-hidden="true" className="absolute -top-0.5 -right-0.5 min-w-5 h-5 px-1 rounded-full bg-red-600 text-white text-xs font-bold flex items-center justify-center">
      {count > 99 ? "99+" : count}
    </span>
  );

export default UnreadBadge;
