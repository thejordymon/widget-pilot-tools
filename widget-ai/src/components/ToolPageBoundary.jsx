import { Component } from "react";

export default class ToolPageBoundary extends Component {
    state = { failed: false };

    static getDerivedStateFromError() {
        return { failed: true };
    }

    render() {
        if (this.state.failed) {
            return (
                <div role="alert" className="rounded-xl border border-gray-200 bg-white p-6">
                    <h2 className="text-lg font-semibold text-gray-900">This tool couldn’t load</h2>
                    <p className="mt-2 text-gray-600">Please reload the page. Any unsaved entries may need to be entered again.</p>
                    <button type="button" onClick={() => window.location.reload()} className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
                        Reload tool
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}
