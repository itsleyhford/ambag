// backend/src/middleware/idParams.js
// Checks that :classId, :groupId ... in the URL are positive whole numbers.
// A bad id ("abc", "-1", "1.5") answers 404 "Not found." instead of a
// validation error, so the API doesn't hint at what ids exist.
import { HttpError } from "../utils/httpError.js";

export function idParams(...names) {
  return (req, res, next) => {
    for (const name of names) {
      const value = Number(req.params[name]);
      if (!/^\d+$/.test(req.params[name] ?? "") || !Number.isSafeInteger(value) || value <= 0) {
        throw new HttpError(404, "Not found.");
      }
      req.params[name] = value;
    }
    next();
  };
}
