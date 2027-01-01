import { Component } from 'react';
import { useTranslation } from '../../hooks/useTranslation';
import { ExclamationTriangleIcon, ArrowPathIcon } from '@heroicons/react/24/outline';

// A class cannot use hooks, so the words come through this.
const Text = ({ name }) => useTranslation().t(name);

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({
      error: error,
      errorInfo: errorInfo
    });
    
    // Log error to your error reporting service
    console.error('Error caught by boundary:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div role="alert" className="min-h-screen flex items-center justify-center bg-gray-50">
          <div className="max-w-md w-full p-6 bg-white rounded-lg shadow-md">
            <div className="flex flex-col items-center text-center">
              <ExclamationTriangleIcon className="h-16 w-16 text-red-500 mb-4" />
              <h1 className="text-2xl font-bold text-gray-900 mb-2">
                <Text name="pageBroken" />
              </h1>
              <p className="text-gray-600 mb-6">
                <Text name="pageBrokenText" />
              </p>
              <div className="space-x-4">
                <button
                  onClick={() => window.location.reload()}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 flex items-center"
                >
                  <ArrowPathIcon className="h-5 w-5 mr-2" />
                  <Text name="refreshPage" />
                </button>
              </div>
              {import.meta.env.DEV && (
                <div className="mt-6 text-left w-full">
                  <details className="bg-gray-50 p-4 rounded-md">
                    <summary className="text-sm text-gray-700 cursor-pointer">
                      Error Details
                    </summary>
                    <pre className="mt-2 text-xs text-red-600 overflow-auto">
                      {this.state.error?.toString()}
                      {'\n'}
                      {this.state.errorInfo?.componentStack}
                    </pre>
                  </details>
                </div>
              )}
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
