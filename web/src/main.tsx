import "./platform/webViewCompatibility.js";

// Separate the graphs so bundled application dependencies evaluate after the compatibility APIs.
void import("./startApplication");
