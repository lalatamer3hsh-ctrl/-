import { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-[#FAF7F2] flex items-center justify-center p-6 text-center"
        >
          <div className="max-w-md bg-white rounded-2xl border border-[#DFD4C8] p-6 space-y-4 shadow-md">
            <h1 className="text-xl font-extrabold text-[#991B1B]">
              حدث خطأ غير متوقع
            </h1>
            <p className="text-sm text-[#4A3F3A]">
              يرجى إعادة تحميل الصفحة للمتابعة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="bg-[#991B1B] text-yellow-300 font-extrabold text-sm px-6 py-2.5 rounded-xl cursor-pointer"
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
