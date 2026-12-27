import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { getMe, updateAvatar } from './api';
import { ChevronLeft, ChevronRight, Save, ArrowLeft } from 'lucide-react';
import { UserAvatar } from './ui';
import { toast, toastErro } from './feedback';

const MotionDiv = motion.div;

const AVATAR_STYLES = ['bottts', 'adventurer', 'avataaars', 'micah', 'lorelei'];
const STYLE_NAMES = {
    bottts: 'Astro Bot (Robô)',
    adventurer: 'Aventureiro',
    avataaars: 'Humano Clássico',
    micah: 'Minimalista',
    lorelei: 'Ilustrado'
};

export default function Profile({ onBackToDashboard, onLogout }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [styleIndex, setStyleIndex] = useState(0);
    const [fotoEditada, setFotoEditada] = useState('');

    useEffect(() => {
        let ativo = true;
        getMe()
            .then(data => { if (ativo) { setUser(data); setFotoEditada(data.foto_avatar); } })
            .catch(err => console.error(err))
            .finally(() => { if (ativo) setLoading(false); });
        return () => { ativo = false; };
    }, []);

    const handleGenerateAvatar = (direction) => {
        const newSeed = Math.random().toString(36).substring(2, 10);
        const delta = direction === 'next' ? 1 : -1;
        const newIndex = (styleIndex + delta + AVATAR_STYLES.length) % AVATAR_STYLES.length;
        setStyleIndex(newIndex);
        setFotoEditada(`https://api.dicebear.com/7.x/${AVATAR_STYLES[newIndex]}/svg?seed=${encodeURIComponent(newSeed)}&radius=50&backgroundColor=b6e3f4,c0aede,d1d4f9,ffd5dc,ffdfbf`);
    };

    const handleSaveAvatar = async () => {
        setSaving(true);
        try {
            await updateAvatar(fotoEditada);
            setUser(u => ({ ...u, foto_avatar: fotoEditada }));
            toast('Avatar salvo com sucesso!');
        } catch (e) {
            toastErro(e, 'Erro ao salvar avatar');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <div className="loading-screen" role="status">Carregando perfil...</div>;
    if (!user) {
        return (
            <div className="loading-screen" role="alert" style={{ color: 'var(--priority-urgent)' }}>
                <p>Erro ao carregar seus dados.</p>
                <button className="btn btn-ghost" style={{ marginTop: '1rem' }} onClick={onBackToDashboard}>Voltar</button>
            </div>
        );
    }

    const isDirty = fotoEditada !== user.foto_avatar;

    return (
        <div className="profile-wrapper">
            <MotionDiv
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="glass-panel profile-card"
            >
                <button onClick={onBackToDashboard} className="btn btn-ghost btn-sm profile-back">
                    <ArrowLeft size={16} aria-hidden="true" /> Voltar
                </button>

                <h2 style={{ marginBottom: '1.5rem', fontWeight: 600 }}>Perfil</h2>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginBottom: '2rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
                        <button onClick={() => handleGenerateAvatar('prev')} className="round-btn round-btn-lg" aria-label="Avatar anterior"><ChevronLeft /></button>
                        <UserAvatar src={fotoEditada} name={user.nome} size="120px" borda={3} />
                        <button onClick={() => handleGenerateAvatar('next')} className="round-btn round-btn-lg" aria-label="Próximo avatar"><ChevronRight /></button>
                    </div>
                    <p className="text-secondary" style={{ fontSize: '0.8rem' }}>Estilo do avatar: <strong style={{ color: 'var(--text-primary)' }}>{STYLE_NAMES[AVATAR_STYLES[styleIndex]]}</strong></p>

                    {isDirty && (
                        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem' }}>
                            <button onClick={() => setFotoEditada(user.foto_avatar)} className="btn btn-ghost btn-sm">Descartar</button>
                            <button onClick={handleSaveAvatar} disabled={saving} className="btn btn-success btn-sm">
                                <Save size={16} aria-hidden="true" /> {saving ? 'Salvando...' : 'Salvar avatar'}
                            </button>
                        </div>
                    )}
                </div>

                <h3 style={{ marginBottom: '0.2rem', fontWeight: 600 }}>{user.nome}</h3>
                <p className="text-secondary" style={{ marginBottom: '2rem', wordBreak: 'break-all' }}>{user.email}</p>

                <div className="info-box">
                    <p className="text-secondary" style={{ fontSize: '0.9rem', marginBottom: '0.5rem' }}>
                        Membro desde: <strong style={{ color: 'var(--text-primary)' }}>{user.criado_em ? new Date(user.criado_em).toLocaleDateString('pt-BR') : '—'}</strong>
                    </p>
                    <p className="text-secondary" style={{ fontSize: '0.9rem' }}>
                        Login: <strong style={{ color: 'var(--text-primary)' }}>{user.googleUser ? (user.temSenha ? 'Google e senha' : 'Google') : 'E-mail e senha'}</strong>
                    </p>
                </div>

                <button onClick={onLogout} className="btn btn-danger-outline" style={{ padding: '1rem 3rem' }}>
                    Encerrar Sessão
                </button>
            </MotionDiv>
        </div>
    );
}
