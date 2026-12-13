import React, { useEffect } from 'react';
import DrawingStudio from './features/studio/DrawingStudio';
import OriginApp from './legacy/OriginApp';

function App() {
  const isOrigin = window.location.pathname.replace(/\/+$/, '') === '/origin';

  useEffect(() => {
    document.title = isOrigin ? 'LowCreate | Original app' : 'LowCreate';
  }, [isOrigin]);

  return isOrigin ? <OriginApp /> : <DrawingStudio />;
}

export default App;
