import { fireEvent, render, screen } from '@testing-library/react';
import App from './App';

jest.mock('roughjs/bundled/rough.esm', () => ({
  __esModule: true,
  default: {
    generator: () => ({}),
    canvas: () => ({ draw: jest.fn() }),
  },
}));

afterEach(() => {
  window.history.pushState({}, '', '/');
});

test('opens LowCreate with working drawing tool selection', () => {
  render(<App />);

  const brush = screen.getByRole('button', { name: 'Brush' });
  const eraser = screen.getByRole('button', { name: 'Eraser' });

  expect(screen.getByRole('heading', { name: 'Canvas settings' })).toBeInTheDocument();
  expect(brush).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(eraser);
  expect(eraser).toHaveAttribute('aria-pressed', 'true');
  expect(brush).toHaveAttribute('aria-pressed', 'false');
});

test('allows drawing on the canvas from the keyboard', async () => {
  render(<App />);

  const canvas = screen.getByRole('application', { name: /Interactive drawing canvas/ });
  fireEvent.focus(canvas);
  expect(document.querySelector('.keyboard-cursor')).not.toBeInTheDocument();
  fireEvent.keyDown(canvas, { key: 'ArrowRight' });
  fireEvent.keyDown(canvas, { key: ' ' });

  expect(await screen.findByText('1 mark')).toBeInTheDocument();
});

test('shows an error when an invalid project file is opened', async () => {
  render(<App />);

  const input = document.querySelector('input[type="file"]');
  const file = new File(['not json'], 'broken.json', { type: 'application/json' });
  fireEvent.change(input, { target: { files: [file] } });

  expect(await screen.findByRole('alert')).toHaveTextContent('The project file is not valid JSON.');
});

test('opens a valid project file and restores its artwork', async () => {
  render(<App />);

  const project = {
    version: 1,
    elements: [{
      id: 0,
      type: 'brush',
      points: [[10, 10, 0.5], [20, 20, 0.5]],
      color: '#252a36',
      size: 9,
      opacity: 1,
    }],
  };
  const file = new File([JSON.stringify(project)], 'lowcreate-project.json', {
    type: 'application/json',
  });
  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(await screen.findByText('1 mark')).toBeInTheDocument();
});

test('opens a layered project and restores its canvas color', async () => {
  render(<App />);

  const project = {
    version: 2,
    backgroundColor: '#dbeafe',
    layers: [{
      id: 'folder-1',
      type: 'folder',
      name: 'Folder 1',
      visible: true,
      expanded: true,
      children: [{
        id: 'layer-2',
        type: 'layer',
        name: 'Ink layer',
        visible: true,
        elements: [{
          id: 0,
          type: 'brush',
          points: [[10, 10, 0.5], [20, 20, 0.5]],
          color: '#252a36',
          size: 9,
          opacity: 1,
        }],
      }],
    }],
  };
  const file = new File([JSON.stringify(project)], 'lowcreate-layered-project.json', {
    type: 'application/json',
  });
  fireEvent.change(document.querySelector('input[type="file"]'), {
    target: { files: [file] },
  });

  expect(await screen.findByText('1 mark')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ink layer' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  expect(
    screen.getByRole('application', { name: /Interactive drawing canvas/ }).parentElement
  ).toHaveStyle({ backgroundColor: '#dbeafe' });
});

test('starts with a white canvas and supports a custom background color', () => {
  render(<App />);

  const canvas = screen.getByRole('application', { name: /Interactive drawing canvas/ });
  expect(canvas.parentElement).toHaveStyle({ backgroundColor: '#ffffff' });

  fireEvent.change(screen.getByLabelText('Background'), {
    target: { value: '#aabbcc' },
  });
  expect(canvas.parentElement).toHaveStyle({ backgroundColor: '#aabbcc' });
  fireEvent.change(screen.getByLabelText('Background'), {
    target: { value: '#121212' },
  });
  expect(screen.getByText('Choose a tool and start drawing').parentElement).toHaveStyle({
    color: '#f3f0e9',
  });
});

test('adds layers and folders, then merges adjacent layers', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Add layer' }));
  expect(screen.getByRole('button', { name: 'Layer 2' })).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(screen.getByRole('button', { name: 'Merge down' }));
  expect(screen.getByRole('button', { name: 'Layer 1' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Layer 1 + Layer 2' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Add folder' }));
  fireEvent.click(screen.getByRole('button', { name: 'Add layer to Folder 1' }));
  expect(screen.getByRole('button', { name: 'Layer 2' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Collapse Folder 1' })).toHaveAttribute(
    'aria-expanded',
    'true'
  );
  fireEvent.click(screen.getByRole('button', { name: 'Collapse Folder 1' }));
  expect(screen.getByRole('button', { name: 'Expand Folder 1' })).toHaveAttribute(
    'aria-expanded',
    'false'
  );
  expect(screen.queryByRole('button', { name: 'Add layer to Folder 1' })).not.toBeInTheDocument();
});

test('renames layers and folders after a double-click', () => {
  render(<App />);

  fireEvent.doubleClick(screen.getByText('Layer 1'));
  const renameInput = screen.getByRole('textbox', { name: 'Rename Layer 1' });
  fireEvent.change(renameInput, { target: { value: 'Ink' } });
  fireEvent.blur(renameInput);

  expect(screen.getByRole('button', { name: 'Ink' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Undo/ }));
  expect(screen.getByRole('button', { name: 'Layer 1' })).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Add folder' }));
  fireEvent.doubleClick(screen.getByRole('button', { name: 'Folder 1' }));
  const folderInput = screen.getByRole('textbox', { name: 'Rename Folder 1' });
  fireEvent.change(folderInput, { target: { value: 'Sketch group' } });
  fireEvent.blur(folderInput);

  expect(screen.getByRole('button', { name: 'Sketch group' })).toBeInTheDocument();
});

test('deletes the selected layer and prevents deleting the last layer', () => {
  render(<App />);

  const deleteButton = screen.getByRole('button', { name: 'Delete layer' });
  expect(deleteButton).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Add layer' }));
  expect(deleteButton).toBeEnabled();
  fireEvent.click(deleteButton);

  expect(screen.queryByRole('button', { name: 'Layer 2' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Layer 1' })).toHaveAttribute('aria-pressed', 'true');
  expect(deleteButton).toBeDisabled();
});

test('reorders layers and folders by dragging their rows', () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Add layer' }));
  const layerList = screen.getByRole('list');
  const transfer = {
    draggedId: '',
    setData(format, value) {
      this.draggedId = value;
    },
    getData() {
      return this.draggedId;
    },
  };
  let items = Array.from(layerList.children);
  fireEvent.dragStart(items[0], { dataTransfer: transfer });
  fireEvent.dragOver(items[1], { dataTransfer: transfer, clientY: 1 });
  fireEvent.drop(items[1], { dataTransfer: transfer, clientY: 1 });
  items = Array.from(layerList.children);
  expect(items[0]).toHaveTextContent('Layer 1');
  expect(items[1]).toHaveTextContent('Layer 2');

  fireEvent.click(screen.getByRole('button', { name: 'Add folder' }));
  items = Array.from(layerList.children);
  const folder = layerList.querySelector('.folder-item');
  const bottomLayer = items[2];
  fireEvent.dragStart(folder, { dataTransfer: transfer });
  fireEvent.dragOver(bottomLayer, { dataTransfer: transfer, clientY: 1 });
  fireEvent.drop(bottomLayer, { dataTransfer: transfer, clientY: 1 });
  items = Array.from(layerList.children);
  expect(items[2]).toHaveTextContent('Folder 1');
});

test('keeps a drawable layer selected when undo removes the active layer', async () => {
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Add layer' }));
  fireEvent.click(screen.getByRole('button', { name: /Undo/ }));

  expect(screen.getByRole('button', { name: 'Layer 1' })).toHaveAttribute('aria-pressed', 'true');
  const canvas = screen.getByRole('application', { name: /Interactive drawing canvas/ });
  fireEvent.focus(canvas);
  fireEvent.keyDown(canvas, { key: ' ' });
  expect(await screen.findByText('1 mark')).toBeInTheDocument();
});

test('keeps the original drawing app available at /origin', () => {
  HTMLCanvasElement.prototype.getContext = jest.fn(() => ({ clearRect: jest.fn() }));
  window.history.pushState({}, '', '/origin');
  render(<App />);

  expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument();
  expect(screen.getByLabelText('Pencil')).toBeInTheDocument();
  expect(document.getElementById('canvas')).toBeInTheDocument();
});
