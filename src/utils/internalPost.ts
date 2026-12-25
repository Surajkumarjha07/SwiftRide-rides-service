export class ServiceError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

// service-to-service POST. 4xx errors are passed on to the caller, anything else becomes 502/503
async function internalPost<T>(url: string, body: {}, timeoutMs: number = 10000): Promise<T> {
    let response: globalThis.Response;

    try {
        response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(timeoutMs)
        });
    } catch (error) {
        console.log(`${url} unreachable: `, (error as Error).message);
        throw new ServiceError(503, "Service is unavailable, try again!");
    }

    const data = await response.json().catch(() => ({})) as { message?: string };

    if (!response.ok) {
        console.log(`${url} failed with ${response.status}: ${data.message}`);
        const clientError = response.status >= 400 && response.status < 500;
        throw new ServiceError(clientError ? response.status : 502, clientError && data.message ? data.message : "Something went wrong, try again!");
    }

    return data as T;
}

export default internalPost;
