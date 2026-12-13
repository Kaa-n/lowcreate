import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getStroke } from 'perfect-freehand';
import './DrawingStudio.css';

const DEFAULT_BACKGROUND = '#ffffff';
const COLORS = ['#252a36', '#bd5d4c', '#d2a34e', '#5f8c72', '#567d9c'];
const TOOLS = [
  { id: 'brush', label: 'Brush', mark: '✎' },
  { id: 'eraser', label: 'Eraser', mark: '⌫' },
  { id: 'line', label: 'Line', mark: '／' },
  { id: 'rectangle', label: 'Rectangle', mark: '□' },
];

function createEmptyDocument() {
  return {
    backgroundColor: DEFAULT_BACKGROUND,
    layers: [{
      id: 'layer-1',
      type: 'layer',
      name: 'Layer 1',
      visible: true,
      elements: [],
    }],
  };
}

function getCanvasTextColor(hexColor) {
  const channels = [1, 3, 5].map(
    index => Number.parseInt(hexColor.slice(index, index + 2), 16) / 255
  );
  const luminance = channels
    .map(channel => channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4)
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
  return luminance > 0.179 ? '#1d1e22' : '#f3f0e9';
}

function strokePath(points, size) {
  if (!points || points.length === 0) return null;
  const outline = getStroke(points, {
    size,
    thinning: 0.55,
    smoothing: 0.55,
    streamline: 0.45,
  });
  if (!outline.length) return null;

  const path = outline.reduce(
    (parts, [x, y], index, pointsArray) => {
      const [nextX, nextY] = pointsArray[(index + 1) % pointsArray.length];
      parts.push(x, y, (x + nextX) / 2, (y + nextY) / 2);
      return parts;
    },
    ['M', ...outline[0], 'Q']
  );
  path.push('Z');
  return new Path2D(path.join(' '));
}

function drawElement(context, element) {
  context.save();
  context.globalAlpha = element.opacity;
  context.lineWidth = element.size;
  context.lineCap = 'round';
  context.lineJoin = 'round';

  if (element.type === 'eraser') {
    context.globalCompositeOperation = 'destination-out';
  } else {
    context.strokeStyle = element.color;
    context.fillStyle = element.color;
  }

  if (element.type === 'brush' || element.type === 'eraser') {
    const path = strokePath(element.points, element.size);
    if (path) context.fill(path);
  } else if (element.type === 'line') {
    context.beginPath();
    context.moveTo(element.x1, element.y1);
    context.lineTo(element.x2, element.y2);
    context.stroke();
  } else if (element.type === 'rectangle') {
    context.strokeRect(
      Math.min(element.x1, element.x2),
      Math.min(element.y1, element.y2),
      Math.abs(element.x2 - element.x1),
      Math.abs(element.y2 - element.y1)
    );
  }

  context.restore();
}

function isValidElement(element) {
  if (!element || !['brush', 'eraser', 'line', 'rectangle'].includes(element.type)) {
    return false;
  }

  if (
    typeof element.color !== 'string' ||
    !Number.isFinite(element.size) ||
    !Number.isFinite(element.opacity)
  ) {
    return false;
  }

  if (element.type === 'brush' || element.type === 'eraser') {
    return Array.isArray(element.points) && element.points.every(
      point => Array.isArray(point) &&
        point.length >= 2 &&
        point.slice(0, 3).every(Number.isFinite)
    );
  }

  return [element.x1, element.y1, element.x2, element.y2].every(Number.isFinite);
}

function isValidLayerNode(node, allowFolder = true) {
  if (
    !node ||
    typeof node.id !== 'string' ||
    typeof node.name !== 'string' ||
    typeof node.visible !== 'boolean'
  ) {
    return false;
  }

  if (node.type === 'folder') {
    return allowFolder &&
      typeof node.expanded === 'boolean' &&
      Array.isArray(node.children) &&
      node.children.every(child => isValidLayerNode(child, false));
  }

  const validRaster = !node.raster || (
    typeof node.raster.data === 'string' &&
    node.raster.data.startsWith('data:image/png;base64,') &&
    Number.isFinite(node.raster.width) &&
    node.raster.width > 0 &&
    Number.isFinite(node.raster.height) &&
    node.raster.height > 0
  );

  return node.type === 'layer' &&
    Array.isArray(node.elements) &&
    node.elements.every(isValidElement) &&
    validRaster;
}

function isValidDocument(documentData) {
  return Boolean(
    documentData &&
    typeof documentData.backgroundColor === 'string' &&
    /^#[0-9a-f]{6}$/i.test(documentData.backgroundColor) &&
    Array.isArray(documentData.layers) &&
    documentData.layers.length > 0 &&
    documentData.layers.every(node => isValidLayerNode(node)) &&
    getLayerNodes(documentData.layers).length > 0
  );
}

function getLayerNodes(nodes) {
  return nodes.reduce((layers, node) => {
    if (node.type === 'folder') return layers.concat(getLayerNodes(node.children));
    return layers.concat(node);
  }, []);
}

function getLayerNode(nodes, id) {
  for (const node of nodes) {
    if (node.id === id) return node;
    if (node.type === 'folder') {
      const child = getLayerNode(node.children, id);
      if (child) return child;
    }
  }
  return null;
}

function getFirstLayerId(nodes) {
  const firstLayer = getLayerNodes(nodes)[0];
  return firstLayer ? firstLayer.id : null;
}

function getLayerLocation(nodes, id, parentFolder = null) {
  const index = nodes.findIndex(node => node.id === id);
  if (index !== -1) return { siblings: nodes, index, parentFolder };

  for (const node of nodes) {
    if (node.type !== 'folder') continue;
    const location = getLayerLocation(node.children, id, node);
    if (location) return location;
  }
  return null;
}

function updateNode(nodes, id, update) {
  return nodes.map(node => {
    if (node.id === id) return update(node);
    if (node.type === 'folder') {
      return { ...node, children: updateNode(node.children, id, update) };
    }
    return node;
  });
}

function updateLayerCollection(nodes, targetId, update) {
  const index = nodes.findIndex(node => node.id === targetId);
  if (index !== -1) return update(nodes, index);

  return nodes.map(node => {
    if (node.type !== 'folder') return node;
    return {
      ...node,
      children: updateLayerCollection(node.children, targetId, update),
    };
  });
}

function removeLayerNode(nodes, id) {
  return updateLayerCollection(nodes, id, (siblings, index) => [
    ...siblings.slice(0, index),
    ...siblings.slice(index + 1),
  ]);
}

function reorderLayerNodes(nodes, draggedId, targetId, insertBefore) {
  if (draggedId === targetId) return nodes;
  const draggedLocation = getLayerLocation(nodes, draggedId);
  const targetLocation = getLayerLocation(nodes, targetId);
  const draggedParentId = draggedLocation && draggedLocation.parentFolder
    ? draggedLocation.parentFolder.id
    : null;
  const targetParentId = targetLocation && targetLocation.parentFolder
    ? targetLocation.parentFolder.id
    : null;
  if (
    !draggedLocation ||
    !targetLocation ||
    draggedParentId !== targetParentId
  ) {
    return nodes;
  }

  return updateLayerCollection(nodes, draggedId, (siblings, draggedIndex) => {
    const reordered = siblings.slice();
    const [draggedNode] = reordered.splice(draggedIndex, 1);
    const targetIndex = reordered.findIndex(node => node.id === targetId);
    if (targetIndex === -1) return siblings;
    reordered.splice(targetIndex + (insertBefore ? 0 : 1), 0, draggedNode);
    return reordered;
  });
}

function insertBeforeNode(nodes, targetId, newNode) {
  const index = nodes.findIndex(node => node.id === targetId);
  if (index !== -1) {
    return [...nodes.slice(0, index), newNode, ...nodes.slice(index)];
  }

  return nodes.map(node => {
    if (node.type !== 'folder') return node;
    return {
      ...node,
      children: insertBeforeNode(node.children, targetId, newNode),
    };
  });
}

function isLayerVisible(nodes, id, parentVisible = true) {
  for (const node of nodes) {
    if (node.id === id) return parentVisible && node.visible;
    if (node.type === 'folder') {
      const visible = isLayerVisible(node.children, id, parentVisible && node.visible);
      if (visible !== null) return visible;
    }
  }
  return null;
}

function getArtworkCount(nodes) {
  return nodes.reduce((count, node) => {
    if (node.type === 'folder') return count + getArtworkCount(node.children);
    return count + node.elements.length + (node.raster ? 1 : 0);
  }, 0);
}

function getNodeCount(nodes, type) {
  return nodes.reduce((total, node) => {
    if (node.type === type) return total + 1;
    if (node.type === 'folder') return total + getNodeCount(node.children, type);
    return total;
  }, 0);
}

function getNextName(nodes, type, prefix) {
  const count = getNodeCount(nodes, type);
  return `${prefix} ${count + 1}`;
}

function collectRasterSources(nodes) {
  return nodes.reduce((sources, node) => {
    if (node.type === 'folder') return sources.concat(collectRasterSources(node.children));
    return node.raster ? sources.concat(node.raster.data) : sources;
  }, []);
}

function createLayerCanvas(layer, width, height, ratio, rasterCache) {
  const buffer = document.createElement('canvas');
  buffer.width = Math.max(1, Math.round(width * ratio));
  buffer.height = Math.max(1, Math.round(height * ratio));
  const context = buffer.getContext('2d');
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  if (layer.raster) {
    const image = rasterCache.get(layer.raster.data);
    if (image) context.drawImage(image, 0, 0, width, height);
  }
  layer.elements.forEach(element => drawElement(context, element));
  return buffer;
}

function renderLayerNodes(context, nodes, width, height, ratio, rasterCache) {
  nodes.slice().reverse().forEach(node => {
    if (!node.visible) return;

    if (node.type === 'folder') {
      const group = document.createElement('canvas');
      group.width = Math.max(1, Math.round(width * ratio));
      group.height = Math.max(1, Math.round(height * ratio));
      const groupContext = group.getContext('2d');
      renderLayerNodes(groupContext, node.children, width, height, ratio, rasterCache);
      context.drawImage(group, 0, 0);
      return;
    }

    context.drawImage(
      createLayerCanvas(node, width, height, ratio, rasterCache),
      0,
      0
    );
  });
}

function downloadFile(contents, type, filename) {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function DrawingStudio() {
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);
  const nodeIdRef = useRef(1);
  const cancelRenameRef = useRef(false);
  const rasterCacheRef = useRef(new Map());
  const [history, setHistory] = useState([createEmptyDocument()]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const [selectedLayerId, setSelectedLayerId] = useState('layer-1');
  const [editingLayerId, setEditingLayerId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [draggedNodeId, setDraggedNodeId] = useState(null);
  const [dropTargetId, setDropTargetId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [tool, setTool] = useState('brush');
  const [color, setColor] = useState(COLORS[0]);
  const [size, setSize] = useState(9);
  const [opacity, setOpacity] = useState(100);
  const [keyboardPoint, setKeyboardPoint] = useState(null);
  const [keyboardAnchor, setKeyboardAnchor] = useState(null);
  const [canvasFocused, setCanvasFocused] = useState(false);
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0, ratio: 1 });
  const [rasterRevision, setRasterRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const documentData = history[historyIndex];
  const layers = documentData.layers;
  const activeLayerId = getLayerNode(layers, selectedLayerId)
    ? selectedLayerId
    : getFirstLayerId(layers);
  const selectedLayer = getLayerNode(layers, activeLayerId);
  const artworkCount = getArtworkCount(layers);
  const artworkSummary = artworkCount === 0
    ? 'Blank canvas'
    : `${artworkCount} ${artworkCount === 1 ? 'mark' : 'marks'}`;
  const selectedLocation = getLayerLocation(layers, activeLayerId);
  const lowerLayer = selectedLocation && selectedLocation.siblings[selectedLocation.index + 1];
  const canDeleteLayer = getLayerNodes(layers).length > 1;
  const mergeHasContent = Boolean(
    selectedLayer &&
    lowerLayer &&
    lowerLayer.type === 'layer' &&
    (selectedLayer.elements.length || selectedLayer.raster ||
      lowerLayer.elements.length || lowerLayer.raster)
  );
  const canMergeDown = Boolean(
    selectedLayer &&
    lowerLayer &&
    lowerLayer.type === 'layer' &&
    selectedLayer.visible &&
    lowerLayer.visible &&
    (!mergeHasContent || (
      canvasSize.width > 0 &&
      canvasSize.height > 0 &&
      (!selectedLayer.raster || rasterCacheRef.current.has(selectedLayer.raster.data)) &&
      (!lowerLayer.raster || rasterCacheRef.current.has(lowerLayer.raster.data))
    ))
  );

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const measure = () => {
      const bounds = canvas.getBoundingClientRect();
      const nextSize = {
        width: bounds.width,
        height: bounds.height,
        ratio: window.devicePixelRatio || 1,
      };
      setCanvasSize(current =>
        current.width === nextSize.width &&
        current.height === nextSize.height &&
        current.ratio === nextSize.ratio
          ? current
          : nextSize
      );
    };

    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (selectedLayerId !== activeLayerId) setSelectedLayerId(activeLayerId);
  }, [activeLayerId, selectedLayerId]);

  useEffect(() => {
    let active = true;
    collectRasterSources(layers).forEach(source => {
      if (rasterCacheRef.current.has(source)) return;
      const image = new Image();
      image.onload = () => {
        if (!active) return;
        rasterCacheRef.current.set(source, image);
        setRasterRevision(revision => revision + 1);
      };
      image.onerror = () => {
        if (active) setError('A merged layer image could not be loaded.');
      };
      image.src = source;
    });
    return () => {
      active = false;
    };
  }, [layers]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || canvasSize.width === 0 || canvasSize.height === 0) return;

    canvas.width = Math.round(canvasSize.width * canvasSize.ratio);
    canvas.height = Math.round(canvasSize.height * canvasSize.ratio);
    const context = canvas.getContext('2d');
    context.setTransform(canvasSize.ratio, 0, 0, canvasSize.ratio, 0, 0);
    context.fillStyle = documentData.backgroundColor;
    context.fillRect(0, 0, canvasSize.width, canvasSize.height);
    context.setTransform(1, 0, 0, 1, 0, 0);

    const visibleDocument = draft && selectedLayer
      ? {
        ...documentData,
        layers: updateNode(layers, activeLayerId, layer => ({
          ...layer,
          elements: [...layer.elements, draft],
        })),
      }
      : documentData;
    renderLayerNodes(
      context,
      visibleDocument.layers,
      canvasSize.width,
      canvasSize.height,
      canvasSize.ratio,
      rasterCacheRef.current
    );
  }, [
    canvasSize,
    documentData,
    draft,
    layers,
    rasterRevision,
    selectedLayer,
    activeLayerId,
  ]);

  useEffect(() => {
    const handleShortcut = event => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z') return;
      if (['INPUT', 'TEXTAREA'].includes(event.target.tagName)) return;
      event.preventDefault();
      if (event.shiftKey) {
        setHistoryIndex(index => Math.min(index + 1, history.length - 1));
      } else {
        setHistoryIndex(index => Math.max(index - 1, 0));
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [history.length]);

  const makeNodeId = () => {
    nodeIdRef.current += 1;
    return `node-${Date.now()}-${nodeIdRef.current}`;
  };

  const commitDocument = nextDocument => {
    setHistory(previous => [...previous.slice(0, historyIndex + 1), nextDocument]);
    setHistoryIndex(historyIndex + 1);
  };

  const startRename = node => {
    if (node.type === 'layer') setSelectedLayerId(node.id);
    setEditingLayerId(node.id);
    setEditingName(node.name);
  };

  const finishRename = (id, name) => {
    const nextName = name.trim();
    setEditingLayerId(null);
    setEditingName('');
    if (!nextName) return;
    const node = getLayerNode(layers, id);
    if (!node || node.name === nextName) return;
    commitDocument({
      ...documentData,
      layers: updateNode(layers, id, current => ({ ...current, name: nextName })),
    });
  };

  const handleRenameKeyDown = (event, node) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.currentTarget.blur();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancelRenameRef.current = true;
      event.currentTarget.blur();
      setEditingLayerId(null);
      setEditingName(node.name);
    }
  };

  const handleDragStart = (event, node) => {
    if (event.target.tagName === 'INPUT') {
      event.preventDefault();
      return;
    }
    event.stopPropagation();
    setDraggedNodeId(node.id);
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', node.id);
    }
  };

  const handleDragOver = (event, node) => {
    if (!draggedNodeId) return;
    const draggedLocation = getLayerLocation(layers, draggedNodeId);
    const targetLocation = getLayerLocation(layers, node.id);
    if (!draggedLocation || !targetLocation) return;
    const draggedParentId = draggedLocation.parentFolder ? draggedLocation.parentFolder.id : null;
    const targetParentId = targetLocation.parentFolder ? targetLocation.parentFolder.id : null;
    if (draggedParentId !== targetParentId) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    setDropTargetId(node.id);
  };

  const handleDrop = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    const draggedId = event.dataTransfer
      ? event.dataTransfer.getData('text/plain') || draggedNodeId
      : draggedNodeId;
    if (draggedId) {
      const bounds = event.currentTarget.getBoundingClientRect();
      const insertBefore = event.clientY < bounds.top + bounds.height / 2;
      const nextLayers = reorderLayerNodes(layers, draggedId, node.id, insertBefore);
      if (nextLayers !== layers) commitDocument({ ...documentData, layers: nextLayers });
    }
    setDraggedNodeId(null);
    setDropTargetId(null);
  };

  const deleteSelectedLayer = () => {
    if (!selectedLayer || !canDeleteLayer) return;
    const nextLayers = removeLayerNode(layers, activeLayerId);
    commitDocument({ ...documentData, layers: nextLayers });
    setSelectedLayerId(getFirstLayerId(nextLayers));
    setEditingLayerId(null);
  };

  const getCanvasPoint = event => {
    const bounds = canvasRef.current.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };

  const commitElement = element => {
    if (!selectedLayer || !isLayerVisible(layers, activeLayerId)) {
      setError('Select a visible layer before drawing.');
      return;
    }
    commitDocument({
      ...documentData,
      layers: updateNode(layers, activeLayerId, layer => ({
        ...layer,
        elements: [...layer.elements, element],
      })),
    });
  };

  const handleCanvasKeyDown = event => {
    const point = keyboardPoint || {
      x: canvasSize.width / 2,
      y: canvasSize.height / 2,
    };

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      event.preventDefault();
      const step = event.shiftKey ? 30 : 10;
      const horizontal = event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
      const vertical = event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
      setKeyboardPoint({
        x: Math.max(0, Math.min(canvasSize.width, point.x + horizontal)),
        y: Math.max(0, Math.min(canvasSize.height, point.y + vertical)),
      });
      return;
    }

    if (event.key !== ' ' && event.key !== 'Enter') return;
    event.preventDefault();
    const baseElement = {
      id: Date.now(),
      type: tool,
      color,
      size,
      opacity: opacity / 100,
    };

    if (tool === 'brush' || tool === 'eraser') {
      commitElement({ ...baseElement, points: [[point.x, point.y, 0.5]] });
    } else if (keyboardAnchor) {
      commitElement({
        ...baseElement,
        x1: keyboardAnchor.x,
        y1: keyboardAnchor.y,
        x2: point.x,
        y2: point.y,
      });
      setKeyboardAnchor(null);
    } else {
      setKeyboardAnchor(point);
    }
  };

  const handlePointerDown = event => {
    if (event.button !== 0) return;
    if (!selectedLayer || !isLayerVisible(layers, activeLayerId)) {
      setError('Select a visible layer before drawing.');
      return;
    }
    const { x, y } = getCanvasPoint(event);
    const element = {
      id: Date.now(),
      type: tool,
      x1: x,
      y1: y,
      x2: x,
      y2: y,
      points: [[x, y, event.pressure || 0.5]],
      color,
      size,
      opacity: opacity / 100,
    };
    setError('');
    setDraft(element);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = event => {
    if (!draft) return;
    const { x, y } = getCanvasPoint(event);
    setDraft(current => {
      if (current.type === 'brush' || current.type === 'eraser') {
        return {
          ...current,
          points: [...current.points, [x, y, event.pressure || 0.5]],
        };
      }
      return { ...current, x2: x, y2: y };
    });
  };

  const finishStroke = () => {
    if (!draft) return;
    commitElement(draft);
    setDraft(null);
  };

  const addLayer = () => {
    if (!selectedLayer) return;
    const newLayer = {
      id: makeNodeId(),
      type: 'layer',
      name: getNextName(layers, 'layer', 'Layer'),
      visible: true,
      elements: [],
    };
    const nextLayers = insertBeforeNode(layers, activeLayerId, newLayer);
    commitDocument({ ...documentData, layers: nextLayers });
    setSelectedLayerId(newLayer.id);
  };

  const addFolder = () => {
    const location = getLayerLocation(layers, activeLayerId);
    if (!location) return;
    const targetId = location.parentFolder ? location.parentFolder.id : activeLayerId;
    const folder = {
      id: makeNodeId(),
      type: 'folder',
      name: getNextName(layers, 'folder', 'Folder'),
      visible: true,
      expanded: true,
      children: [],
    };
    commitDocument({
      ...documentData,
      layers: insertBeforeNode(layers, targetId, folder),
    });
  };

  const addLayerToFolder = folderId => {
    const newLayer = {
      id: makeNodeId(),
      type: 'layer',
      name: getNextName(layers, 'layer', 'Layer'),
      visible: true,
      elements: [],
    };
    commitDocument({
      ...documentData,
      layers: updateNode(layers, folderId, folder => ({
        ...folder,
        expanded: true,
        children: [newLayer, ...folder.children],
      })),
    });
    setSelectedLayerId(newLayer.id);
  };

  const toggleVisibility = id => {
    commitDocument({
      ...documentData,
      layers: updateNode(layers, id, node => ({ ...node, visible: !node.visible })),
    });
  };

  const toggleFolder = id => {
    commitDocument({
      ...documentData,
      layers: updateNode(layers, id, folder => ({
        ...folder,
        expanded: !folder.expanded,
      })),
    });
  };

  const mergeDown = () => {
    if (!canMergeDown || !selectedLocation || !lowerLayer) return;
    let raster = null;
    if (mergeHasContent) {
      const lowerCanvas = createLayerCanvas(
        lowerLayer,
        canvasSize.width,
        canvasSize.height,
        canvasSize.ratio,
        rasterCacheRef.current
      );
      const upperCanvas = createLayerCanvas(
        selectedLayer,
        canvasSize.width,
        canvasSize.height,
        canvasSize.ratio,
        rasterCacheRef.current
      );
      const mergedCanvas = document.createElement('canvas');
      mergedCanvas.width = lowerCanvas.width;
      mergedCanvas.height = lowerCanvas.height;
      const context = mergedCanvas.getContext('2d');
      context.drawImage(lowerCanvas, 0, 0);
      context.drawImage(upperCanvas, 0, 0);
      try {
        raster = {
          data: mergedCanvas.toDataURL('image/png'),
          width: canvasSize.width,
          height: canvasSize.height,
        };
      } catch {
        setError('The selected layers could not be merged.');
        return;
      }
    }

    const mergedLayer = {
      ...lowerLayer,
      name: lowerLayer.name,
      elements: [],
      ...(raster ? { raster } : {}),
    };
    const nextLayers = updateLayerCollection(
      layers,
      activeLayerId,
      (siblings, index) => [
        ...siblings.slice(0, index),
        mergedLayer,
        ...siblings.slice(index + 2),
      ]
    );
    commitDocument({ ...documentData, layers: nextLayers });
    setSelectedLayerId(mergedLayer.id);
  };

  const startNewCanvas = () => {
    const newDocument = createEmptyDocument();
    setHistory([newDocument]);
    setHistoryIndex(0);
    setSelectedLayerId('layer-1');
    setDraft(null);
    setKeyboardAnchor(null);
    setKeyboardPoint(null);
    setError('');
  };

  const savePng = () => {
    const link = document.createElement('a');
    link.download = 'lowcreate.png';
    link.href = canvasRef.current.toDataURL('image/png');
    link.click();
  };

  const saveProject = () => {
    downloadFile(
      JSON.stringify({ version: 2, ...documentData }, null, 2),
      'application/json',
      'lowcreate-project.json'
    );
  };

  const loadProject = event => {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    setLoading(true);
    setError('');

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const content = JSON.parse(reader.result);
        let loadedDocument;
        if (Array.isArray(content)) {
          loadedDocument = {
            backgroundColor: DEFAULT_BACKGROUND,
            layers: [{
              id: 'layer-1',
              type: 'layer',
              name: 'Layer 1',
              visible: true,
              elements: content,
            }],
          };
        } else if (content && content.version === 2) {
          loadedDocument = {
            backgroundColor: content.backgroundColor,
            layers: content.layers,
          };
        } else if (content && Array.isArray(content.elements)) {
          loadedDocument = {
            backgroundColor: DEFAULT_BACKGROUND,
            layers: [{
              id: 'layer-1',
              type: 'layer',
              name: 'Layer 1',
              visible: true,
              elements: content.elements,
            }],
          };
        }

        if (!isValidDocument(loadedDocument)) {
          throw new Error('This project file is not a valid LowCreate project.');
        }
        const firstLayerId = getFirstLayerId(loadedDocument.layers);
        setHistory([createEmptyDocument(), loadedDocument]);
        setHistoryIndex(1);
        setSelectedLayerId(firstLayerId);
      } catch (loadError) {
        setError(
          loadError instanceof SyntaxError
            ? 'The project file is not valid JSON.'
            : loadError.message || 'The project could not be opened.'
        );
      } finally {
        setLoading(false);
      }
    };
    reader.onerror = () => {
      setLoading(false);
      setError('The file could not be read. Choose another project file.');
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const renderRenameInput = node => (
    <input
      className={`layer-rename-input${node.type === 'folder' ? ' folder-rename-input' : ''}`}
      type="text"
      aria-label={`Rename ${node.name}`}
      value={editingName}
      autoFocus
      onChange={event => setEditingName(event.target.value)}
      onBlur={event => {
        if (cancelRenameRef.current) {
          cancelRenameRef.current = false;
          return;
        }
        finishRename(node.id, event.currentTarget.value);
      }}
      onKeyDown={event => handleRenameKeyDown(event, node)}
      onFocus={event => event.currentTarget.select()}
    />
  );

  const handleNameDoubleClick = (event, node) => {
    event.preventDefault();
    event.stopPropagation();
    startRename(node);
  };

  const handleLayerDragEnd = event => {
    event.stopPropagation();
    setDraggedNodeId(null);
    setDropTargetId(null);
  };

  const renderLayerRow = node => {
    if (node.type === 'folder') {
      const rowClassName = [
        'folder-item',
        draggedNodeId === node.id ? 'is-dragging' : '',
        dropTargetId === node.id ? 'is-drop-target' : '',
      ].filter(Boolean).join(' ');
      return (
        <li
          className={rowClassName}
          key={node.id}
          draggable
          onDragStart={event => handleDragStart(event, node)}
          onDragOver={event => handleDragOver(event, node)}
          onDrop={event => handleDrop(event, node)}
          onDragEnd={handleLayerDragEnd}
        >
          <div className="folder-row">
            <button
              className="folder-toggle"
              type="button"
              aria-label={`${node.expanded ? 'Collapse' : 'Expand'} ${node.name}`}
              aria-expanded={node.expanded}
              onClick={() => toggleFolder(node.id)}
            >
              <span aria-hidden="true">{node.expanded ? '⌄' : '›'}</span>
            </button>
            {editingLayerId === node.id
              ? renderRenameInput(node)
              : (
                <button
                  className="folder-name"
                  type="button"
                  aria-expanded={node.expanded}
                  onClick={() => toggleFolder(node.id)}
                  onDoubleClick={event => handleNameDoubleClick(event, node)}
                  onKeyDown={event => {
                    if (event.key === 'F2') {
                      event.preventDefault();
                      startRename(node);
                    }
                  }}
                >
                  {node.name}
                </button>
              )}
            <button
              className="visibility-button"
              type="button"
              aria-label={`${node.visible ? 'Hide' : 'Show'} ${node.name}`}
              aria-pressed={node.visible}
              onClick={() => toggleVisibility(node.id)}
            >
              <span aria-hidden="true">{node.visible ? '◉' : '○'}</span>
            </button>
          </div>
          {node.expanded && (
            <div className="folder-contents">
              {node.children.length > 0 ? (
                <ul className="layer-list nested-layer-list">
                  {node.children.map(renderLayerRow)}
                </ul>
              ) : (
                <p className="folder-empty">Empty folder</p>
              )}
              <button
                className="folder-add-button"
                type="button"
                aria-label={`Add layer to ${node.name}`}
                onClick={() => addLayerToFolder(node.id)}
              >
                + Layer
              </button>
            </div>
          )}
        </li>
      );
    }

    const rowClassName = [
      'layer-item',
      draggedNodeId === node.id ? 'is-dragging' : '',
      dropTargetId === node.id ? 'is-drop-target' : '',
    ].filter(Boolean).join(' ');
    return (
      <li
        className={rowClassName}
        key={node.id}
        draggable
        onDragStart={event => handleDragStart(event, node)}
        onDragOver={event => handleDragOver(event, node)}
        onDrop={event => handleDrop(event, node)}
        onDragEnd={handleLayerDragEnd}
      >
        {editingLayerId === node.id
          ? (
            <div className="layer-select is-selected">
              <span className="layer-thumbnail" aria-hidden="true" />
              {renderRenameInput(node)}
            </div>
          )
          : (
            <button
              className={`layer-select${activeLayerId === node.id ? ' is-selected' : ''}`}
              type="button"
              aria-pressed={activeLayerId === node.id}
              onClick={() => setSelectedLayerId(node.id)}
              onKeyDown={event => {
                if (event.key === 'F2') {
                  event.preventDefault();
                  startRename(node);
                }
              }}
            >
              <span className="layer-thumbnail" aria-hidden="true" />
              <span className="layer-name" onDoubleClick={event => handleNameDoubleClick(event, node)}>
                {node.name}
              </span>
            </button>
          )}
        <button
          className="visibility-button"
          type="button"
          aria-label={`${node.visible ? 'Hide' : 'Show'} ${node.name}`}
          aria-pressed={node.visible}
          onClick={() => toggleVisibility(node.id)}
        >
          <span aria-hidden="true">{node.visible ? '◉' : '○'}</span>
        </button>
      </li>
    );
  };

  return (
    <div className="studio-shell">
      <header className="studio-header">
        <a className="studio-brand" href="/" aria-label="LowCreate home">
          <img
            className="brand-icon"
            src="/images/procreate.png"
            alt=""
            width="36"
            height="36"
          />
          <span>LowCreate</span>
        </a>
        <div className="document-name">
          <span className="document-name-label">Canvas</span>
          <span className="document-name-value">Untitled</span>
        </div>
        <div className="header-actions">
          <button className="button button-quiet" type="button" onClick={startNewCanvas}>
            New
          </button>
          <button className="button button-quiet" type="button" onClick={saveProject}>
            Save project
          </button>
          <button className="button button-save" type="button" onClick={savePng}>
            Export PNG
          </button>
          <a className="origin-link" href="/origin">Original version</a>
        </div>
      </header>

      <main className="studio-main">
        <nav className="tool-rail" aria-label="Drawing tools">
          <p className="rail-heading">Tools</p>
          {TOOLS.map(item => (
            <button
              key={item.id}
              className={`tool-button${tool === item.id ? ' is-active' : ''}`}
              type="button"
              aria-label={item.label}
              aria-pressed={tool === item.id}
              onClick={() => setTool(item.id)}
            >
              <span className="tool-mark" aria-hidden="true">{item.mark}</span>
              <span>{item.label}</span>
            </button>
          ))}
          <div className="rail-divider" />
          <button
            className="tool-button history-button"
            type="button"
            aria-label="Undo (Ctrl or Command+Z)"
            onClick={() => setHistoryIndex(index => Math.max(index - 1, 0))}
            disabled={historyIndex === 0}
          >
            <span className="tool-mark" aria-hidden="true">↶</span>
            <span>Undo</span>
          </button>
          <button
            className="tool-button history-button"
            type="button"
            aria-label="Redo (Ctrl or Command+Shift+Z)"
            onClick={() => setHistoryIndex(index => Math.min(index + 1, history.length - 1))}
            disabled={historyIndex >= history.length - 1}
          >
            <span className="tool-mark" aria-hidden="true">↷</span>
            <span>Redo</span>
          </button>
        </nav>

        <section className="canvas-stage" aria-label="Canvas workspace">
          <div className="canvas-sheet" style={{ backgroundColor: documentData.backgroundColor }}>
            <canvas
              ref={canvasRef}
              role="application"
              aria-label="Interactive drawing canvas. Use arrow keys to move the drawing point, then press Space to draw."
              tabIndex={0}
              onFocus={() => {
                setCanvasFocused(true);
                setKeyboardPoint(point => point || {
                  x: canvasSize.width / 2,
                  y: canvasSize.height / 2,
                });
              }}
              onBlur={() => {
                setCanvasFocused(false);
                setKeyboardAnchor(null);
              }}
              onKeyDown={handleCanvasKeyDown}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={finishStroke}
              onPointerCancel={finishStroke}
            />
            {artworkCount === 0 && !draft && (
              <div
                className="canvas-empty"
                style={{ color: getCanvasTextColor(documentData.backgroundColor) }}
              >
                <p>Choose a tool and start drawing</p>
                <p>Keyboard: use the arrow keys to position, then press Space.</p>
              </div>
            )}
          </div>
          <div className="canvas-caption">
            <span>{artworkSummary}</span>
            <span>Ctrl / ⌘ + Z to undo</span>
          </div>
        </section>

        <aside className="inspector" aria-label="Canvas and brush settings">
          <div className="inspector-heading">
            <h1>Canvas settings</h1>
            <p>Shape each mark and the paper beneath it.</p>
          </div>

          <fieldset className="settings-section">
            <legend>Brush color</legend>
            <div className="swatch-list">
              {COLORS.map(swatch => (
                <button
                  key={swatch}
                  className={`color-swatch${color === swatch ? ' is-selected' : ''}`}
                  style={{ '--swatch-color': swatch }}
                  type="button"
                  aria-label={`Choose color ${swatch}`}
                  aria-pressed={color === swatch}
                  onClick={() => setColor(swatch)}
                />
              ))}
            </div>
            <label className="custom-color-label" htmlFor="custom-color">
              Custom color
              <input
                id="custom-color"
                type="color"
                value={color}
                onChange={event => setColor(event.target.value)}
              />
            </label>
          </fieldset>

          <fieldset className="settings-section canvas-color-section">
            <legend>Canvas color</legend>
            <label className="custom-color-label" htmlFor="canvas-color">
              Background
              <input
                id="canvas-color"
                type="color"
                value={documentData.backgroundColor}
                onChange={event => commitDocument({
                  ...documentData,
                  backgroundColor: event.target.value,
                })}
              />
            </label>
          </fieldset>

          <div className="settings-section range-section">
            <label htmlFor="brush-size">
              <span>Brush size</span>
              <output htmlFor="brush-size">{size} px</output>
            </label>
            <input
              id="brush-size"
              type="range"
              min="1"
              max="48"
              value={size}
              onChange={event => setSize(Number(event.target.value))}
            />
          </div>

          <div className="settings-section range-section">
            <label htmlFor="brush-opacity">
              <span>Opacity</span>
              <output htmlFor="brush-opacity">{opacity}%</output>
            </label>
            <input
              id="brush-opacity"
              type="range"
              min="10"
              max="100"
              step="5"
              value={opacity}
              onChange={event => setOpacity(Number(event.target.value))}
            />
          </div>

          <section className="layers-section" aria-labelledby="layers-heading">
            <div className="layers-heading-row">
              <h2 id="layers-heading">Layers</h2>
              <span>{getLayerNodes(layers).length}</span>
            </div>
            <p className="layers-hint">Double-click a name to rename. Drag a row to reorder.</p>
            <div className="layer-actions">
              <button className="button button-outline" type="button" onClick={addLayer}>
                Add layer
              </button>
              <button className="button button-outline" type="button" onClick={addFolder}>
                Add folder
              </button>
            </div>
            <div className="layer-actions layer-management-actions">
              <button
                className="button button-delete"
                type="button"
                onClick={deleteSelectedLayer}
                disabled={!canDeleteLayer}
              >
                Delete layer
              </button>
              <button
                className="button button-merge"
                type="button"
                onClick={mergeDown}
                disabled={!canMergeDown}
              >
                Merge down
              </button>
            </div>
            <ul className="layer-list">
              {layers.map(renderLayerRow)}
            </ul>
          </section>

          <section className="project-section">
            <h2>Project</h2>
            <button
              className="button button-outline"
              type="button"
              onClick={() => fileInputRef.current.click()}
              disabled={loading}
            >
              {loading ? 'Opening project...' : 'Open project'}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              hidden
              accept="application/json,.json"
              aria-label="Choose a LowCreate project file"
              onChange={loadProject}
            />
            <p className="project-hint">Open a LowCreate project saved as a JSON file.</p>
            {error && <p className="project-error" role="alert">{error}</p>}
          </section>
        </aside>
      </main>

      <footer className="studio-status" aria-live="polite">
        <span>
          {loading
            ? 'Opening project'
            : keyboardAnchor
              ? 'Start point set. Move with the arrow keys, then press Space.'
              : canvasFocused && keyboardPoint
                ? `Keyboard position: ${Math.round(keyboardPoint.x)}, ${Math.round(keyboardPoint.y)}`
                : `Active tool: ${TOOLS.find(item => item.id === tool).label}`}
        </span>
        <span>Canvas: {documentData.backgroundColor.toUpperCase()}</span>
      </footer>
    </div>
  );
}

export default DrawingStudio;
