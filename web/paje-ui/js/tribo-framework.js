/**
 * Tribo OS Web Framework — Entrypoint centralizado de Web Components.
 *
 * Um único ponto de carga para todas as páginas, painéis e aplicativos do sistema:
 *  - TriboFilePicker  (<input type="file"> -> modal do Workspace)
 *  - TriboColorPicker (<input type="color"> -> popover inline)
 *  - TriboSelect      (<select> com >10 opções -> galeria modal pesquisável)
 */
import './core/TriboOrigin.js';
import './components/TriboFilePicker.js';
import './components/TriboColorPicker.js';
import './components/TriboSelect.js';
import './components/TriboTextarea.js';
