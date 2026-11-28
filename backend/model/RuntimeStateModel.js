const { model } = require("mongoose");
const { RuntimeStateSchema } = require("../schemas/RuntimeStateSchema");

const RuntimeStateModel = model("runtimeState", RuntimeStateSchema);

module.exports = { RuntimeStateModel };
