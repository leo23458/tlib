/*
 * PageAutomation.js
 * tlib JavaScript library - Version 2.0.0
 * Registers tlib.PageAutomation in the shared global tlib namespace.
 */

(function (root) {
    'use strict';

    const tlib = root.tlib || (root.tlib = {});
    tlib.VERSION = "2.0.0";

class PageAutomation {
    static VERSION = '4.0.0';
    static _messageStore = Object.create(null);
    static _activeContexts = new Set();
    static _receiverRemove = null;
    static _receiverStarted = false;

    static matchesURL(value, pattern) {
        try {
            const url = value instanceof URL ? value : new URL(String(value));
            const rule = String(pattern || '').trim();
            if (rule === '<all_urls>') return true;
            const match = rule.match(/^(\*|https?|file|ftp):\/\/([^/]*)(\/.*)$/i);
            if (!match) return false;
            const [, schemePattern, hostPatternRaw, pathPattern] = match;
            const scheme = url.protocol.replace(/:$/, '').toLowerCase();
            const schemePatternLower = schemePattern.toLowerCase();
            if (schemePatternLower === '*') {
                if (!['http', 'https'].includes(scheme)) return false;
            } else if (scheme !== schemePatternLower) return false;

            const hostPattern = hostPatternRaw.toLowerCase();
            const hostname = url.hostname.toLowerCase();
            if (hostPattern === '*') {
                // Any host.
            } else if (hostPattern.startsWith('*.')) {
                const suffix = hostPattern.slice(2);
                if (hostname !== suffix && !hostname.endsWith(`.${suffix}`)) return false;
            } else if (hostname !== hostPattern) return false;

            const escaped = pathPattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
            const pathRegex = new RegExp(`^${escaped}$`);
            return pathRegex.test(`${url.pathname}${url.search}`);
        } catch {
            return false;
        }
    }

    static getElements(selector) {
        if (!selector || !String(selector).trim()) throw new Error('CSS selector is required.');
        let elements;
        try { elements = Array.from(document.querySelectorAll(selector)); }
        catch (error) { throw new Error(`Invalid selector: ${error.message}`); }
        const automationHost = document.getElementById('page-automation-host');
        elements = elements.filter(element => !automationHost?.contains(element));
        if (!elements.length) throw new Error(`No elements found: ${selector}`);
        return elements;
    }

    static getTargets(selector, options = {}) {
        const elements = this.getElements(selector);
        return options.all ? elements : elements.slice(0, 1);
    }

    static dispatchEvents(element) {
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
    }

    static readText(element) {
        if (element instanceof HTMLInputElement) {
            if (['checkbox', 'radio'].includes(element.type)) return element.checked;
            return element.value;
        }
        if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return element.value;
        return (element.innerText ?? element.textContent ?? '').trim();
    }

    static async click(selector, options = {}) {
        const elements = this.getTargets(selector, options);
        for (const element of elements) {
            element.scrollIntoView({ block: 'center', inline: 'nearest' });
            element.click();
        }
        return elements.length;
    }

    static async extractText(selector, options = {}) {
        const elements = options.all ? this.getElements(selector) : this.getTargets(selector, options);
        return elements.map(element => this.readText(element));
    }

    static async setText(selector, value, options = {}) {
        const elements = this.getTargets(selector, options);
        const text = String(value ?? '');
        for (const element of elements) {
            if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) element.value = text;
            else element.textContent = text;
            this.dispatchEvents(element);
        }
        return elements.length;
    }

    static async insertText(selector, value, options = {}) {
        const elements = this.getTargets(selector, options);
        const text = String(value ?? '');
        for (const element of elements) {
            if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
                const start = element.selectionStart ?? element.value.length;
                const end = element.selectionEnd ?? start;
                element.setRangeText(text, start, end, 'end');
            } else if (element.isContentEditable) {
                element.focus();
                let inserted = false;
                try { inserted = document.execCommand('insertText', false, text); } catch {}
                if (!inserted) element.appendChild(document.createTextNode(text));
            } else element.appendChild(document.createTextNode(text));
            this.dispatchEvents(element);
        }
        return elements.length;
    }

    static resolveCheckInput(target) {
        const element = target instanceof HTMLInputElement
            ? target
            : (target instanceof HTMLLabelElement && target.control) ||
              target.querySelector?.('input[type="checkbox"], input[type="radio"]');
        if (!(element instanceof HTMLInputElement) || !['checkbox', 'radio'].includes(element.type)) {
            throw new Error('Checkbox or radio input expected.');
        }
        return element;
    }

    static async check(selector, options = {}) {
        const targets = this.getTargets(selector, options);
        for (const target of targets) {
            const element = this.resolveCheckInput(target);
            element.checked = true;
            this.dispatchEvents(element);
        }
        return targets.length;
    }

    static async uncheck(selector, options = {}) {
        const targets = this.getTargets(selector, options);
        for (const target of targets) {
            const element = this.resolveCheckInput(target);
            if (element.type === 'radio') throw new Error('Radio buttons cannot be unchecked.');
            element.checked = false;
            this.dispatchEvents(element);
        }
        return targets.length;
    }

    static async toggle(selector, options = {}) {
        const targets = this.getTargets(selector, options);
        for (const target of targets) {
            const element = this.resolveCheckInput(target);
            if (element.type !== 'checkbox') throw new Error('Toggle requires a checkbox.');
            element.checked = !element.checked;
            this.dispatchEvents(element);
        }
        return targets.length;
    }

    static getSelectOptions(selector) {
        const select = this.getElements(selector)[0];
        if (!(select instanceof HTMLSelectElement)) throw new Error('A SELECT element is required.');
        return Array.from(select.options).map(option => ({
            value: option.value, text: option.text.trim(),
            disabled: option.disabled, selected: option.selected
        }));
    }

    static async selectOption(selector, value, options = {}) {
        const elements = this.getTargets(selector, options);
        const wanted = String(value ?? '');
        for (const element of elements) {
            if (!(element instanceof HTMLSelectElement)) throw new Error('Select option requires a SELECT element.');
            const option = Array.from(element.options).find(item => item.value === wanted) ||
                Array.from(element.options).find(item => item.text.trim() === wanted) ||
                Array.from(element.options).find(item => item.text.trim().toLowerCase() === wanted.toLowerCase());
            if (!option) throw new Error(`Option not found: ${wanted}`);
            if (option.disabled) throw new Error(`Option is disabled: ${wanted}`);
            element.value = option.value;
            this.dispatchEvents(element);
        }
        return elements.length;
    }

    static async wait(milliseconds) {
        const duration = Math.max(0, Math.min(60000, Number(milliseconds) || 0));
        const helper = globalThis.tlib?.Util?.sleep;
        if (typeof helper === 'function') await helper(duration);
        else await new Promise(resolve => setTimeout(resolve, duration));
    }

    static _bridge() {
        const library = globalThis.tlib || (typeof tlib !== 'undefined' ? tlib : null);
        return library?.CrossTabBridge || null;
    }

    // Install one persistent listener so messages that arrive before the user
    // presses a generated start button are retained for the eventual run.
    static listen() {
        const bridge = this._bridge();
        if (!bridge?.receive) return null;
        if (this._receiverStarted) return this._receiverRemove;

        let allowedOrigins = [];
        try { if (document.referrer) allowedOrigins = [new URL(document.referrer).origin]; } catch {}
        if (!allowedOrigins.length) allowedOrigins = [location.origin];

        this._receiverStarted = true;
        this._receiverRemove = bridge.receive(async data => {
            if (!data || typeof data !== 'object' || !data.namespace) return;
            const key = String(data.namespace);
            this._messageStore[key] = data.message;
            for (const context of this._activeContexts) {
                context.receivedMessages[key] = data.message;
                context.tempVars[key] = data.message;
            }
        }, { allowedOrigins });
        return this._receiverRemove;
    }

    static stopListening() {
        try { this._receiverRemove?.(); } finally { this._receiverRemove = null; this._receiverStarted = false; }
    }

    static async newTab(url, namespace, message) {
        const bridge = this._bridge();
        if (!bridge?.open) throw new Error('tlib.CrossTabBridge.open is unavailable.');
        const targetUrl = new URL(String(url || '').trim(), location.href);
        const messageNamespace = String(namespace || '').trim();
        if (!messageNamespace) throw new Error('A messaging namespace is required.');
        const result = await bridge.open(targetUrl.href, { namespace: messageNamespace, message });
        if (!result) throw new Error('Could not open the tab or transfer the message. Check popup permissions.');
        return result.window;
    }

    static _resolveValue(action, context) {
        switch (action.valueSource || 'literal') {
            case 'temp': {
                const key = action.valueVariable || '';
                if (!Object.prototype.hasOwnProperty.call(context.tempVars, key)) throw new Error(`Temporary variable not found: ${key}`);
                return context.tempVars[key];
            }
            case 'message': {
                const key = action.messageVariable || context.namespace;
                if (!Object.prototype.hasOwnProperty.call(context.receivedMessages, key)) throw new Error(`Message not received for namespace: ${key}`);
                return context.receivedMessages[key];
            }
            default: return action.value ?? '';
        }
    }

    static async _execute(action, context) {
        const options = { all: Boolean(action.all) };
        switch (action.type) {
            case 'click': return this.click(action.selector, options);
            case 'extract': {
                const values = await this.extractText(action.selector, options);
                if (action.variable) context.tempVars[action.variable] = values;
                return values;
            }
            case 'setText': return this.setText(action.selector, this._resolveValue(action, context), options);
            case 'insertText': return this.insertText(action.selector, this._resolveValue(action, context), options);
            case 'check': return this.check(action.selector, options);
            case 'uncheck': return this.uncheck(action.selector, options);
            case 'toggle': return this.toggle(action.selector, options);
            case 'selectOption': return this.selectOption(action.selector, action.value, options);
            case 'wait': return this.wait(action.value);
            case 'newTab': {
                const sources = Array.isArray(action.messageSources) && action.messageSources.length
                    ? action.messageSources : [{ type: 'url' }];
                const values = sources.map(source => {
                    if (source.type === 'url') return location.href;
                    if (source.type === 'temp') {
                        if (!Object.prototype.hasOwnProperty.call(context.tempVars, source.variable)) {
                            throw new Error(`Temporary variable not found: ${source.variable}`);
                        }
                        return context.tempVars[source.variable];
                    }
                    throw new Error(`Unknown message source: ${source.type}`);
                });
                const message = values.length === 1 ? values[0] : values;
                return this.newTab(action.url, action.namespace || context.namespace, message);
            }
            default: throw new Error(`Unsupported action: ${action.type}`);
        }
    }

    static async run(actionList, options = {}) {
        if (!Array.isArray(actionList)) throw new TypeError('PageAutomation.run expects an action array.');
        this.listen();
        const context = {
            tempVars: Object.assign(Object.create(null), this._messageStore),
            receivedMessages: Object.assign(Object.create(null), this._messageStore),
            namespace: String(options.namespace || '').trim()
        };
        this._activeContexts.add(context);

        let succeeded = 0;
        let failed = 0;
        try {
            for (let index = 0; index < actionList.length; index++) {
                if (options.shouldStop?.()) break;
                const action = actionList[index];
                try {
                    options.onLog?.(`Executing ${index + 1}/${actionList.length}`, action);
                    const result = await this._execute(action, context);
                    if (action.type === 'extract') options.onExtract?.(action, result);
                    succeeded++;
                    options.onStatus?.(index, `Completed: ${action.name || action.type}`, 'good');
                    if (action.type !== 'wait' && action.delay > 0) await this.wait(action.delay);
                } catch (error) {
                    failed++;
                    options.onStatus?.(index, `Failed: ${error.message}`, 'error');
                    if (options.continueOnError === false) throw error;
                    console.error('[PageAutomation] Action failed:', index + 1, action, error);
                }
            }
            return { succeeded, failed };
        } finally {
            this._activeContexts.delete(context);
        }
    }
}

    tlib.PageAutomation = PageAutomation;

})(globalThis);
