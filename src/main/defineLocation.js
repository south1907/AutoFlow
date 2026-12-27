"use strict";

const path = require("node:path");
const { defaultDataDir } = require("../core/db");

const appVersion = {
  name: "AutoFlow",
  version: "3.0.0",
  inforApp: {
    port: Number(process.env.PORT || process.env.AUTOFLOW_PORT) || 3750,
    host: process.env.HOST || (process.env.AUTOFLOW_ALLOW_REMOTE === "1" ? "0.0.0.0" : "127.0.0.1")
  }
};

const pathRoot = global.pathRoot || defaultDataDir();
const profilePath = global.profilePath || path.join(pathRoot, "profiles");

module.exports = {
  appVersion,
  pathRoot,
  profilePath
};
