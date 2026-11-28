const { model } = require("mongoose");
const { LiveQuoteSchema } = require("../schemas/LiveQuoteSchema");

const LiveQuoteModel = new model("livequote", LiveQuoteSchema);

module.exports = { LiveQuoteModel };
