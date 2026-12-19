import ReactNamespace from "react";

/** The React instance of the game. */
const React = (globalThis as unknown as { React: typeof ReactNamespace }).React;

export default React;
