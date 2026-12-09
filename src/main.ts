/**
 * @module main
 * Browser entry point: loads the stylesheet and mounts the UI into `#app`.
 */
import './styles/index.css';
import { mountApp } from './ui/app';

const root = document.getElementById('app');
if (root) {
  mountApp(root);
}
