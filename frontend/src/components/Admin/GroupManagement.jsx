// src/components/Admin/GroupManagement.jsx
import React, { useState, useEffect } from 'react';
import groupService from '../../services/groupService';
import Modal from '../Modal'; // Reutilizamos tu componente Modal

// Componente de formulario para crear/editar grupo (lo crearemos después)
import GroupForm from './GroupForm';

function GroupManagement() {
    const [groups, setGroups] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    // Estados para modales
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [isDeleteConfirmModalOpen, setIsDeleteConfirmModalOpen] = useState(false);

    // Estado para el grupo seleccionado en edición o eliminación
    const [selectedGroup, setSelectedGroup] = useState(null);

    // Estado para el formulario de grupo (creación o edición)
    const [groupFormData, setGroupFormData] = useState({ name: '', description: '' });
    const [isSubmitting, setIsSubmitting] = useState(false); // Para formularios
    const [formError, setFormError] = useState(null); // Errores específicos del formulario


    // --- Cargar grupos ---
    const fetchGroups = async () => {
        setIsLoading(true);
        setError(null);
        try {
            const groupsData = await groupService.listGroups();
            setGroups(groupsData);
        } catch (err) {
            console.error('Error cargando grupos:', err);
            setError(err.message || 'Error al cargar grupos.');
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchGroups();
    }, []); // Cargar al montar el componente


    // --- Handlers de Modales ---
    const openCreateModal = () => {
        setGroupFormData({ name: '', description: '' }); // Resetear formulario
        setFormError(null);
        setIsCreateModalOpen(true);
    };
    const closeCreateModal = () => {
        setIsCreateModalOpen(false);
        setGroupFormData({ name: '', description: '' }); // Limpiar al cerrar
        setFormError(null);
    };

    const openEditModal = (group) => {
        setSelectedGroup(group); // Guardar grupo a editar
        setGroupFormData({ name: group.name, description: group.description || '' }); // Cargar datos al formulario
        setFormError(null);
        setIsEditModalOpen(true);
    };
    const closeEditModal = () => {
        setIsEditModalOpen(false);
        setSelectedGroup(null); // Limpiar al cerrar
        setGroupFormData({ name: '', description: '' });
        setFormError(null);
    };

    const openDeleteConfirmModal = (group) => {
        setSelectedGroup(group); // Guardar grupo a eliminar
        setFormError(null); // Limpiar errores de eliminación previos
        setIsDeleteConfirmModalOpen(true);
    };
    const closeDeleteConfirmModal = () => {
        setIsDeleteConfirmModalOpen(false);
        setSelectedGroup(null); // Limpiar al cerrar
        setFormError(null);
    };


    // --- Handlers de Acciones (Crear, Editar, Eliminar) ---

    const handleCreateGroup = async (e) => {
        e.preventDefault();
        setFormError(null);
        setIsSubmitting(true);

        if (!groupFormData.name.trim()) {
            setFormError('El nombre del grupo es obligatorio.');
            setIsSubmitting(false);
            return;
        }

        try {
            await groupService.createGroup(groupFormData);
            fetchGroups(); // Recargar la lista de grupos
            closeCreateModal(); // Cerrar modal
        } catch (err) {
            console.error('Error creando grupo:', err);
            setFormError(err?.response?.data?.message || err?.message || 'Error al crear el grupo.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleUpdateGroup = async (e) => {
        e.preventDefault();
        setFormError(null);
        setIsSubmitting(true);

         if (!selectedGroup || !groupFormData.name.trim()) {
             setFormError('Faltan datos para actualizar.');
             setIsSubmitting(false);
             return;
         }


        try {
            await groupService.updateGroup(selectedGroup._id, groupFormData);
            fetchGroups(); // Recargar la lista de grupos
            closeEditModal(); // Cerrar modal
        } catch (err) {
            console.error(`Error actualizando grupo ${selectedGroup?._id}:`, err);
            setFormError(err?.response?.data?.message || err?.message || 'Error al actualizar el grupo.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteGroup = async () => {
         if (!selectedGroup) return;

         setFormError(null); // Limpiar errores de eliminación
         setIsSubmitting(true); // Usamos isSubmitting para el botón de eliminar también

         try {
             await groupService.deleteGroup(selectedGroup._id);
             fetchGroups(); // Recargar la lista de grupos
             closeDeleteConfirmModal(); // Cerrar modal de confirmación
         } catch (err) {
             console.error(`Error eliminando grupo ${selectedGroup?._id}:`, err);
              // Mostrar error en el modal de confirmación
             setFormError(err?.response?.data?.message || err?.message || 'Error al eliminar el grupo.');
         } finally {
              setIsSubmitting(false);
         }

    };


    if (isLoading) {
        return <div className="text-center text-muted">Cargando grupos...</div>;
    }

    if (error) {
        return <div className="status-error">Error: {error}</div>;
    }


    return (
        <div>
            <h2 className="text-2xl text-ink">Gestión de Grupos</h2>
            <p className="mt-2 mb-6 text-sm text-muted">
                Define equipos, audiencias y permisos con una tabla más legible y acciones mejor separadas.
            </p>

            {/* Botón para crear nuevo grupo */}
            <button
                onClick={openCreateModal}
                className="app-button-primary mb-6"
            >
                Crear Nuevo Grupo
            </button>

            {/* Tabla de Grupos */}
            <div className="app-table-shell">
                <table className="app-table">
                    <thead>
                        <tr>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Nombre</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Descripción</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Miembros</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Creado Por</th>
                            <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-muted uppercase tracking-wider">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {groups.map((group) => (
                            <tr key={group._id}>
                                <td className="whitespace-nowrap text-sm font-medium text-ink">{group.name}</td>
                                <td className="text-sm text-muted">{group.description}</td>
                                <td className="whitespace-nowrap text-sm text-muted">{group.memberCount}</td> {/* Mostrar el conteo */}
                                 <td className="whitespace-nowrap text-sm text-muted">{group.createdBy?.username || 'N/A'}</td> {/* Mostrar nombre del creador */}
                                <td className="whitespace-nowrap text-right text-sm font-medium">
                                    <button
                                        onClick={() => openEditModal(group)}
                                        className="table-action mr-4"
                                    >
                                        Editar
                                    </button>
                                    <button
                                        onClick={() => openDeleteConfirmModal(group)}
                                        className="table-action-danger"
                                    >
                                        Eliminar
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {/* --- Modales --- */}

            {/* Modal Crear Grupo */}
            <Modal isOpen={isCreateModalOpen} onClose={closeCreateModal} title="Crear Nuevo Grupo">
                <GroupForm
                    formData={groupFormData}
                    setFormData={setGroupFormData}
                    onSubmit={handleCreateGroup}
                    onCancel={closeCreateModal}
                    isLoading={isSubmitting}
                    error={formError}
                    submitButtonText="Crear Grupo"
                />
            </Modal>

            {/* Modal Editar Grupo */}
            <Modal isOpen={isEditModalOpen} onClose={closeEditModal} title={`Editar Grupo: ${selectedGroup?.name || ''}`}>
                 <GroupForm
                    formData={groupFormData}
                    setFormData={setGroupFormData}
                    onSubmit={handleUpdateGroup}
                    onCancel={closeEditModal}
                    isLoading={isSubmitting}
                    error={formError}
                    submitButtonText="Guardar Cambios"
                />
            </Modal>

            {/* Modal Confirmar Eliminación */}
            <Modal isOpen={isDeleteConfirmModalOpen} onClose={closeDeleteConfirmModal} title="Confirmar Eliminación">
                <div className="text-center">
                    <p className="mb-4">
                        ¿Estás seguro de que quieres eliminar el grupo{" "}
                        <strong>"{selectedGroup?.name}"</strong>?
                    </p>
                     {formError && ( // Mostrar error si hay un problema al eliminar
                        <p className="text-danger text-sm mb-3 bg-danger-bg p-2 rounded">{formError}</p>
                     )}
                    <div className="flex justify-center gap-4">
                        <button
                            type="button"
                            onClick={closeDeleteConfirmModal}
                            disabled={isSubmitting}
                            className="px-4 py-2 bg-surface-3 text-ink rounded hover:bg-surface-3 focus:outline-none"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleDeleteGroup}
                            disabled={isSubmitting}
                            className={`px-4 py-2 text-danger-on bg-danger rounded hover:brightness-95 focus:outline-none ${
                                isSubmitting ? "opacity-50 cursor-not-allowed" : ""
                            }`}
                        >
                            {isSubmitting ? "Eliminando..." : "Eliminar"}
                        </button>
                    </div>
                </div>
            </Modal>


        </div>
    );
}

export default GroupManagement;
