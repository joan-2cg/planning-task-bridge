import React from 'react';
import logoLocal from '../assets/logo-alcaldia2.png';
import { motion } from 'framer-motion';

interface LogoProps {
  className?: string;
  variant?: 'white' | 'color';
}

/**
 * Componente Logo Institucional con Efectos Premium
 * Incluye un barrido de luz (shimmer) sutil y escalado reactivo.
 */
const Logo: React.FC<LogoProps> = ({ className = "", variant = 'color' }) => {
  const getVariantClass = () => {
    switch (variant) {
      case 'white':
        return "brightness-0 invert opacity-90";
      case 'color':
      default:
        return "drop-shadow-[0_4px_12px_rgba(0,0,0,0.1)] saturate-[1.05]";
    }
  };

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className={`relative group inline-block overflow-hidden rounded-2xl ${className}`}
    >
      {/* Imagen del Logo con transición suave */}
      <img
        src={logoLocal}
        alt="Alcaldía de Medellín"
        className={`w-full h-auto object-contain transition-all duration-700 ease-[0.16,1,0.3,1] group-hover:scale-[1.05] group-hover:filter group-hover:brightness-110 ${getVariantClass()}`}
        loading="eager"
      />

      {/* Efecto Shimmer Avanzado (Barrido de luz) */}
      <div className="absolute inset-0 w-full h-full pointer-events-none">
        <motion.div
          initial={{ x: '-150%', skewX: -25 }}
          whileHover={{ x: '150%' }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
          className="absolute top-0 w-1/2 h-full bg-gradient-to-r from-transparent via-white/20 to-transparent"
        />
      </div>

      {/* Resplandor sutil perimetral */}
      <div className="absolute inset-0 border border-white/0 group-hover:border-white/10 rounded-2xl transition-colors duration-700" />
    </motion.div>
  );
};

export default Logo;
