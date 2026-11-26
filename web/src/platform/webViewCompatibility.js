// Chromium 83 accepts the transformed JavaScript syntax but lacks these APIs.
// Load before feature modules evaluate, including the startup settings catalogue.
import "core-js/es/string/replace-all.js";
import "core-js/es/array/at.js";
import "core-js/es/object/has-own.js";
import "core-js/stable/structured-clone.js";
