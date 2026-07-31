import SafeImage from './SafeImage.jsx';
import { getStudentVisual } from '../data/imageAssets.js';

export default function StudentVisual({
  student,
  pose = 'standing',
  outfit = 'workwear',
  expression = 'calm',
  className = '',
  decorative = false,
}) {
  const src = getStudentVisual(student?.avatarId, {
    pose,
    outfit,
    expression,
  });
  const label = student?.name ? `${student.name} 학생` : '선택한 학생';

  return (
    <SafeImage
      src={src}
      label={label}
      decorative={decorative}
      className={`select-none object-contain object-bottom drop-shadow-[0_16px_14px_rgba(33,45,65,.26)] ${className}`}
      fallbackClassName={`rounded-[40%] bg-gradient-to-t from-sky-100 to-white/20 ${className}`}
    />
  );
}
