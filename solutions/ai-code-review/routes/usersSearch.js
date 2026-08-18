const crypto = require("crypto");
const { requireAuth } = require("../middleware/requireAuth");
const { createUserRateLimit } = require("../middleware/rateLimit");
const { escapeLikeTerm } = require("../utils/escapeLike");
const { sendError } = require("../utils/httpError");

const MAX_QUERY_LENGTH = 100;
const SEARCH_RESULT_LIMIT = 25;

function registerUsersSearch(app, db, { rateLimit } = {}) {
  if (!app || typeof app.post !== "function") {
    throw new Error("registerUsersSearch requires an Express-like app");
  }
  if (!db || typeof db.query !== "function") {
    throw new Error("registerUsersSearch requires db.query");
  }

  const rateLimitByUser = rateLimit || createUserRateLimit({ windowMs: 60_000, max: 30 });

  app.post("/users/search", requireAuth, rateLimitByUser, async (req, res) => {
    const requestId =
      (typeof req.headers["x-request-id"] === "string" && req.headers["x-request-id"]) ||
      crypto.randomUUID();

    if (!req.user?.canSearchUsers) {
      return sendError(
        res,
        403,
        "FORBIDDEN",
        "You do not have permission to search users",
        {},
        requestId
      );
    }

    try {
      const raw = req.body?.q;
      const searchTerm = typeof raw === "string" ? raw.trim() : "";

      if (!searchTerm) {
        return sendError(
          res,
          400,
          "VALIDATION_FAILED",
          "`q` is required and must be a non-empty string",
          { fields: { q: "required" } },
          requestId
        );
      }

      if (searchTerm.length > MAX_QUERY_LENGTH) {
        return sendError(
          res,
          422,
          "VALIDATION_FAILED",
          "`q` is too long",
          { fields: { q: `maxLength=${MAX_QUERY_LENGTH}` } },
          requestId
        );
      }

      const likePattern = `%${escapeLikeTerm(searchTerm)}%`;
      const sql = `
        SELECT id, name, email
        FROM users
        WHERE name ILIKE $1 ESCAPE '\\'
        ORDER BY name ASC
        LIMIT $2
      `;
      const { rows } = await db.query(sql, [likePattern, SEARCH_RESULT_LIMIT]);
      return res.json({ data: rows, requestId });
    } catch (err) {
      console.error("users/search failed", { requestId, err });
      return sendError(res, 500, "INTERNAL_ERROR", "Unexpected error while searching users", {}, requestId);
    }
  });
}

module.exports = { registerUsersSearch, SEARCH_RESULT_LIMIT };
