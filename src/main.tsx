import ReactDOM from 'react-dom/client';
import App from './App';
import {preloadVehicle} from './components/Vehicle';
import './styles.css';
import './immersive.css';
import './polish.css';
import './apple-system.css';
import './gallery.css';

if(!['#module','#results','#analysis'].includes(location.hash))preloadVehicle();
ReactDOM.createRoot(document.getElementById('root')!).render(<App/>);

import './weather.css';
import './results-refinement.css';
