export function filterLawyers(lawyers, filters) {

  const {
    searchQuery,
    specialization,
    experience,
    location,
    priceRange,
    rating
  } = filters;

  let filtered = [...lawyers];

  if (searchQuery) {

    const query = searchQuery.toLowerCase();

    filtered = filtered.filter((lawyer) => {
      const fullName = `${lawyer?.first_name || ""} ${lawyer?.last_name || ""}`.toLowerCase();
      return (
        fullName.includes(query) ||
        lawyer?.specialization?.toLowerCase().includes(query) ||
        lawyer?.location?.toLowerCase().includes(query)
      );
    });

  }

  if (specialization) {

    filtered = filtered.filter(
      (lawyer) =>
        lawyer.specialization?.toLowerCase() ===
        specialization.toLowerCase()
    );

  }

  if (experience) {

    const [min, max] = experience
      .split("-")
      .map((num) => (num === "plus" ? Infinity : parseInt(num)));

    filtered = filtered.filter((lawyer) => {

      const years = parseInt(lawyer.experience) || 0;

      return years >= min && (!max || years <= max || max === Infinity);

    });

  }

  if (location) {

    filtered = filtered.filter(
      (lawyer) =>
        lawyer.location?.toLowerCase() === location.toLowerCase()
    );

  }

  if (priceRange) {

    const [min, max] = priceRange
      .split("-")
      .map((num) => (num === "plus" ? Infinity : parseInt(num)));

    filtered = filtered.filter((lawyer) => {

      const fee = parseInt(lawyer.consultation_fee) || 0;

      return fee >= min && (!max || fee <= max || max === Infinity);

    });

  }

  if (rating) {

    const [min, max] = rating
      .split("-")
      .map((num) => (num === "plus" ? 5 : parseFloat(num)));

    filtered = filtered.filter((lawyer) => {

      const rate = parseFloat(lawyer.rating) || 0;

      // No rating is not the same as a low rating.
      if (!rate) return false;

      return rate >= min && (!max || rate <= max || max === 5);

    });

  }

  return filtered;

}
