import { onTestFinished } from "vitest";

/** Supplies the dialog methods missing from jsdom for the duration of a test. */
export function installTestDialogSupport(): void {
    const prototype = HTMLDialogElement.prototype;
    const methods = {
        showModal: {
            configurable: true,
            value(this: HTMLDialogElement) {
                this.open = true;
            },
        },
        close: {
            configurable: true,
            value(this: HTMLDialogElement) {
                this.open = false;
                this.dispatchEvent(new Event("close"));
            },
        },
    };

    for (const name of ["showModal", "close"] as const) {
        if (typeof prototype[name] === "function") {
            continue;
        }
        const original = Object.getOwnPropertyDescriptor(prototype, name);
        Object.defineProperty(prototype, name, methods[name]);
        onTestFinished(() => {
            if (original === undefined) {
                Reflect.deleteProperty(prototype, name);
            } else {
                Object.defineProperty(prototype, name, original);
            }
        });
    }
}
