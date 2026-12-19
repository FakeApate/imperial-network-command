import ReactNamespace from "react";
import ReactDomNamespace from "react-dom";

const game = globalThis as unknown as {
	React: typeof ReactNamespace;
	ReactDOM: typeof ReactDomNamespace;
};

/** The React instance of the game. */
const React = game.React;
/** The ReactDOM instance of the game. */
export const ReactDOM = game.ReactDOM;

export default React;
