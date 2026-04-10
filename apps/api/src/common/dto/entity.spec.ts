import { describe, it, expect } from '@jest/globals';
import { Upload } from '../../uploads/entities/upload.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { Folder } from '../../folders/entities/folder.entity.js';
import { User } from '../../users/entities/user.entity.js';
import { Notification } from '../../notifications/entities/notification.entity.js';

describe('Entities coverage', () => {
  it('should initialize Upload', () => {
    const entity = new Upload();
    expect(entity).toBeDefined();
  });
  it('should initialize Project', () => {
    const entity = new Project();
    expect(entity).toBeDefined();
  });
  it('should initialize Folder', () => {
    const entity = new Folder();
    expect(entity).toBeDefined();
  });
  it('should initialize User', () => {
    const entity = new User();
    expect(entity).toBeDefined();
  });
  it('should initialize Notification', () => {
    const entity = new Notification();
    expect(entity).toBeDefined();
  });
});
