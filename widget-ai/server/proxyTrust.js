export function configureProxyTrust(app) {
    // The hosting proxy and the Vite development proxy connect on internal
    // networks. Trust only those hops, not an arbitrary chain from the internet.
    // Express walks right-to-left and stops at the first untrusted (public) IP,
    // ignoring any client-supplied addresses farther left in X-Forwarded-For.
    app.set("trust proxy", "loopback, linklocal, uniquelocal");
}
