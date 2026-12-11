/*
 * Util.js
 * tlib JavaScript library - Version 2.0.0
 * Registers tlib.Util in the shared global tlib namespace.
 */

(function (root) {
    'use strict';

    const tlib = root.tlib || (root.tlib = {});
    tlib.VERSION = "2.0.0";

class Util {

        /**
         * Waits for the specified number of milliseconds.
         * @param {number} ms - Delay in milliseconds.
         * @returns {Promise<void>} Resolves after the delay.
         */
        static sleep(ms) {
            console.debug("[tlib.Util] sleep:", ms, "ms");
            return new Promise(resolve => setTimeout(resolve, ms));
        }

        /**
         * Writes a message to the console and appends it to the page.
         * @param {*} text1 - First text part.
         * @param {*} text2 - Optional second text part.
         * @param {*} text3 - Optional third text part.
         * @param {*} text4 - Optional fourth text part.
         * @param {*} text5 - Optional fifth text part.
         * @returns {void}
         */
        static log(text1, text2 = "", text3 = "", text4 = "", text5 = "") {

            const text = text1 + text2 + text3 + text4 + text5;

            console.log("Log: " + text);
            console.debug("[tlib.Util] Appending log message to document.");

            const txt = document.createElement("pre");
            txt.style.fontSize = "12px";
            txt.textContent = text;
            txt.style.whiteSpace = "pre-wrap";
            txt.style.marginTop = "2px";
            txt.style.color = text1.includes("[ERROR]") ? "#990000" : "#000000";

            document.body.appendChild(txt);
        }
    }

    tlib.Util = Util;

})(globalThis);
