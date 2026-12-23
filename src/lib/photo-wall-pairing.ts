function takePairingFragment() {
    const { hash, pathname, search } = window.location;
    if (!hash.startsWith('#pair=')) return '';
    window.history.replaceState(window.history.state, '', pathname + search);
    return hash;
}

// The client instrumentation entry runs before hydration. Keep the initial
// fragment in memory just until the screen mounts, never in browser storage.
let initialFragment = typeof window !== 'undefined' && /^\/live-photo-wall\/screen\/?$/.test(window.location.pathname)
    ? takePairingFragment() : '';

export function consumePairingFragment() {
    // Client navigation and subsequent hash changes can supply a newer link.
    const fragment = takePairingFragment() || initialFragment;
    initialFragment = '';
    return fragment;
}
