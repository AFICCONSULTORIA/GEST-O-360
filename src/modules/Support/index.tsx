import React from 'react';
import { AdminUser, Institution } from '../../types';
import { MySupportCasesView } from '../../components/support/MySupportCasesView';

interface SupportModuleProps {
  currentUser: AdminUser | null;
  institution: Institution | null;
}

export const SupportModule: React.FC<SupportModuleProps> = ({ currentUser, institution }) => {
  return <MySupportCasesView currentUser={currentUser} currentInstitution={institution} />;
};
