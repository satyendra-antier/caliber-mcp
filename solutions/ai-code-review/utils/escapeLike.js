// utils/escapeLike.js
// Escape LIKE/ILIKE wildcards so user input is matched literally.
// Used with: WHERE name ILIKE $1 ESCAPE '\'
// Order matters: escape backslashes first, then % and _.

function escapeLikeTerm(term) {
  return String(term)
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

module.exports = { escapeLikeTerm };
