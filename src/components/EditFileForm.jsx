// src/components/EditFileForm.jsx
import React from 'react';

function EditFileForm({
    formData, // Objeto con { filename, description, tags, assignedGroupId }
    setFormData, // Función para actualizar formData en HomePage
    groupsToShow,
    onSubmit,
    onCancel,
    isLoading,
    error
}) {

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    return (
        <form onSubmit={onSubmit}>
            {/* Nombre/Título */}
            <div className="mb-4">
                <label htmlFor="editFilename" className="block text-sm font-medium text-ink mb-1">Nombre/Título:</label>
                <input
                    type="text"
                    id="editFilename"
                    name="filename" // Nombre del campo debe coincidir con la clave en formData
                    value={formData.filename || ''}
                    onChange={handleChange}
                    required
                    className="w-full px-3 py-2 border border-field-border rounded-md shadow-sm focus:outline-none focus:ring-accent focus:border-accent"
                />
            </div>

             {/* Descripción */}
             <div className="mb-4">
                <label htmlFor="editDescription" className="block text-sm font-medium text-ink mb-1">Descripción (Opcional):</label>
                <textarea
                    id="editDescription"
                    name="description"
                    value={formData.description || ''}
                    onChange={handleChange}
                    rows="2"
                    className="w-full px-3 py-2 border border-field-border rounded-md shadow-sm focus:outline-none focus:ring-accent focus:border-accent"
                ></textarea>
            </div>

             {/* Tags */}
             <div className="mb-4">
                <label htmlFor="editTags" className="block text-sm font-medium text-ink mb-1">Etiquetas (Opcional, separadas por coma):</label>
                <input
                    type="text"
                    id="editTags"
                    name="tags"
                    value={formData.tags || ''}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-field-border rounded-md shadow-sm focus:outline-none focus:ring-accent focus:border-accent"
                 />
            </div>

             {/* Grupo */}
             <div className="mb-4">
                <label htmlFor="editGroupId" className="block text-sm font-medium text-ink mb-1">Asignar a Grupo (Opcional):</label>
                <select
                    id="editGroupId"
                    name="assignedGroupId"
                    value={formData.assignedGroupId || ''}
                    onChange={handleChange}
                    className="w-full px-3 py-2 border border-field-border rounded-md shadow-sm focus:outline-none focus:ring-accent focus:border-accent bg-card"
                >
                     <option value="">Público (Ninguno)</option>
                     {groupsToShow?.map(group => (
                        <option key={group._id} value={group._id}>{group.name}</option>
                     ))}
                 </select>
             </div>

            {/* Error */}
            {error && <p className="text-danger text-sm mb-3">{error}</p>}

            {/* Botones */}
            <div className="flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={isLoading} className="px-4 py-2 bg-surface-3 text-ink rounded hover:bg-surface-3 focus:outline-none">Cancelar</button>
                <button type="submit" disabled={isLoading} className={`px-4 py-2 text-on-accent bg-accent rounded hover:bg-accent-2 focus:outline-none ${isLoading ? 'opacity-50 cursor-not-allowed' : ''}`}>
                    {isLoading ? 'Guardando...' : 'Guardar Cambios'}
                </button>
            </div>
        </form>
    );
}

export default EditFileForm;