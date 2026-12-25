export function captainServiceUrl(path: string) {
    const host = process.env.CAPTAIN_SERVICE_HOST || "localhost";
    const port = process.env.CAPTAIN_SERVICE_PORT || "4002";
    return `http://${host}:${port}${path}`;
}
