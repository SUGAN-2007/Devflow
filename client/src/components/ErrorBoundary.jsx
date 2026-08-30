import { Component } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Unhandled Application Error:', error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex flex-col items-center justify-center bg-[#000000] text-[#e2e8f0] p-6 text-center">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mb-4">
            <AlertCircle size={28} />
          </div>
          <h2 className="text-lg font-bold text-white mb-1">Something went wrong</h2>
          <p className="text-xs text-[#64748b] max-w-sm mb-6">
            An unexpected client error occurred. Try refreshing the workspace.
          </p>
          <button
            onClick={this.handleReload}
            className="px-4 py-2 bg-[#4FC3F7] text-[#0D0D0F] font-bold text-xs rounded-xl flex items-center gap-2 hover:opacity-90 cursor-pointer shadow-lg shadow-[#4FC3F7]/10"
          >
            <RefreshCw size={14} /> Reload Workspace
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
