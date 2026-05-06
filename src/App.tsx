import { Spreadsheet } from './components/Spreadsheet';
import './index.css';

function App() {
  return (
    <div className="app-container">
      <header className="app-header">
        <h1 className="main-title">Spreadsheet Engine</h1>
      </header>
      <main className="app-main">
        <Spreadsheet />
      </main>
    </div>
  );
}

export default App;
