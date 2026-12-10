import 'dotenv/config';
import User from '../models/User.js';
import Warehouse from '../models/Warehouse.js';
import Inventory from '../models/Inventory.js';
import Vehicle from '../models/Vehicle.js';
import Emergency from '../models/Emergency.js';
import ReliefOrder from '../models/ReliefOrder.js';
import AgentExecution from '../models/AgentExecution.js';
import Notification from '../models/Notification.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { BENGALURU_LOCATIONS, ROLES } from '../config/constants.js';

export async function seedDatabase({ clearExisting = false } = {}) {
  if (clearExisting) {
    await Promise.all([
      Notification.deleteMany({}),
      AgentExecution.deleteMany({}),
      ReliefOrder.deleteMany({}),
      Emergency.deleteMany({}),
      Vehicle.deleteMany({}),
      Inventory.deleteMany({}),
      Warehouse.deleteMany({}),
      User.deleteMany({})
    ]);
  }

  // 1. Create Warehouses first (managers assigned right after user creation)
  const warehouses = await Warehouse.insertMany([
    {
      name: 'Electronic City Relief Hub',
      code: 'WH-EC01',
      locationName: 'Electronic City',
      coordinates: BENGALURU_LOCATIONS['Electronic City'],
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      status: 'OPERATIONAL',
      contactPhone: '+91-80-4100-1001',
      capacityUnits: 8000,
      isSimulated: true
    },
    {
      name: 'Whitefield Logistics Depot',
      code: 'WH-WF02',
      locationName: 'Whitefield',
      coordinates: BENGALURU_LOCATIONS.Whitefield,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      status: 'OPERATIONAL',
      contactPhone: '+91-80-4100-1002',
      capacityUnits: 7500,
      isSimulated: true
    },
    {
      name: 'Koramangala Central Supply',
      code: 'WH-KM03',
      locationName: 'Koramangala',
      coordinates: BENGALURU_LOCATIONS.Koramangala,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      status: 'OPERATIONAL',
      contactPhone: '+91-80-4100-1003',
      capacityUnits: 6000,
      isSimulated: true
    },
    {
      name: 'Bommanahalli Rapid Staging',
      code: 'WH-BM04',
      locationName: 'Bommanahalli',
      coordinates: BENGALURU_LOCATIONS.Bommanahalli,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      status: 'OPERATIONAL',
      contactPhone: '+91-80-4100-1004',
      capacityUnits: 5000,
      isSimulated: true
    }
  ]);

  const [whEC, whWF, whKM, whBM] = warehouses;

  // 2. Create Demo Users (1+ per role)
  const citizen = await User.create({
    name: 'Priya Nair',
    email: 'citizen@resqnet.ai',
    password: 'Citizen@123',
    role: ROLES.CITIZEN,
    phone: '+91-98450-11223',
    location: 'Electronic City, Bengaluru'
  });

  const admin = await User.create({
    name: 'Arjun Rao',
    email: 'admin@resqnet.ai',
    password: 'Admin@123',
    role: ROLES.ADMIN,
    phone: '+91-98450-99001',
    location: 'Bengaluru Command HQ'
  });

  const whManagerEC = await User.create({
    name: 'Vikram Shetty',
    email: 'warehouse@resqnet.ai',
    password: 'Warehouse@123',
    role: ROLES.WAREHOUSE_MANAGER,
    phone: '+91-98450-44556',
    location: 'Electronic City, Bengaluru',
    assignedWarehouse: whEC._id
  });

  const whManagerWF = await User.create({
    name: 'Meera Iyer',
    email: 'whitefield.mgr@resqnet.ai',
    password: 'Warehouse@123',
    role: ROLES.WAREHOUSE_MANAGER,
    phone: '+91-98450-77889',
    location: 'Whitefield, Bengaluru',
    assignedWarehouse: whWF._id
  });

  await Warehouse.findByIdAndUpdate(whEC._id, { manager: whManagerEC._id });
  await Warehouse.findByIdAndUpdate(whWF._id, { manager: whManagerWF._id });
  await Warehouse.findByIdAndUpdate(whKM._id, { manager: admin._id });
  await Warehouse.findByIdAndUpdate(whBM._id, { manager: whManagerEC._id });

  // 3. Create 16 Inventory Records (>= 10 required)
  await Inventory.insertMany([
    // Electronic City Hub
    { warehouse: whEC._id, itemName: 'Drinking Water', category: 'Hydration', quantity: 650, unit: 'liters', minThreshold: 100, lastUpdatedBy: whManagerEC._id },
    { warehouse: whEC._id, itemName: 'Food Packets', category: 'Nutrition', quantity: 420, unit: 'packets', minThreshold: 80, lastUpdatedBy: whManagerEC._id },
    { warehouse: whEC._id, itemName: 'Medical Kits', category: 'Medical', quantity: 95, unit: 'kits', minThreshold: 25, lastUpdatedBy: whManagerEC._id },
    { warehouse: whEC._id, itemName: 'Blankets', category: 'Shelter', quantity: 140, unit: 'units', minThreshold: 40, lastUpdatedBy: whManagerEC._id },
    { warehouse: whEC._id, itemName: 'First Aid Kits', category: 'Medical', quantity: 32, unit: 'kits', minThreshold: 35, lastUpdatedBy: whManagerEC._id }, // Low stock warning

    // Whitefield Depot
    { warehouse: whWF._id, itemName: 'Drinking Water', category: 'Hydration', quantity: 800, unit: 'liters', minThreshold: 120, lastUpdatedBy: whManagerWF._id },
    { warehouse: whWF._id, itemName: 'Food Packets', category: 'Nutrition', quantity: 550, unit: 'packets', minThreshold: 100, lastUpdatedBy: whManagerWF._id },
    { warehouse: whWF._id, itemName: 'Medical Kits', category: 'Medical', quantity: 130, unit: 'kits', minThreshold: 30, lastUpdatedBy: whManagerWF._id },
    { warehouse: whWF._id, itemName: 'Blankets', category: 'Shelter', quantity: 210, unit: 'units', minThreshold: 50, lastUpdatedBy: whManagerWF._id },

    // Koramangala Central
    { warehouse: whKM._id, itemName: 'Drinking Water', category: 'Hydration', quantity: 500, unit: 'liters', minThreshold: 100, lastUpdatedBy: admin._id },
    { warehouse: whKM._id, itemName: 'Food Packets', category: 'Nutrition', quantity: 300, unit: 'packets', minThreshold: 75, lastUpdatedBy: admin._id },
    { warehouse: whKM._id, itemName: 'Medical Kits', category: 'Medical', quantity: 18, unit: 'kits', minThreshold: 25, lastUpdatedBy: admin._id }, // Low stock warning
    { warehouse: whKM._id, itemName: 'First Aid Kits', category: 'Medical', quantity: 110, unit: 'kits', minThreshold: 25, lastUpdatedBy: admin._id },

    // Bommanahalli Rapid Staging
    { warehouse: whBM._id, itemName: 'Drinking Water', category: 'Hydration', quantity: 450, unit: 'liters', minThreshold: 100, lastUpdatedBy: admin._id },
    { warehouse: whBM._id, itemName: 'Food Packets', category: 'Nutrition', quantity: 240, unit: 'packets', minThreshold: 60, lastUpdatedBy: admin._id },
    { warehouse: whBM._id, itemName: 'Blankets', category: 'Shelter', quantity: 40, unit: 'units', minThreshold: 45, lastUpdatedBy: admin._id } // Low stock warning
  ]);

  // 4. Create 7 Vehicles (>= 6 required)
  const vehicles = await Vehicle.insertMany([
    {
      vehicleId: 'RESQ-VH-01',
      name: 'Electronic City Rapid Van Alpha',
      type: 'Delivery Van',
      capacityUnits: 250,
      currentLocationName: 'Electronic City',
      coordinates: BENGALURU_LOCATIONS['Electronic City'],
      homeWarehouse: whEC._id,
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      driverName: 'Karthik Gowda (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-02',
      name: 'Electronic City Heavy Hauler',
      type: 'Mini Truck',
      capacityUnits: 550,
      currentLocationName: 'Electronic City',
      coordinates: BENGALURU_LOCATIONS['Electronic City'],
      homeWarehouse: whEC._id,
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      driverName: 'Suresh Babu (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-03',
      name: 'Whitefield Med-Responder 1',
      type: 'Emergency Vehicle',
      capacityUnits: 160,
      currentLocationName: 'Whitefield',
      coordinates: BENGALURU_LOCATIONS.Whitefield,
      homeWarehouse: whWF._id,
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      driverName: 'Ramesh Nair (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-04',
      name: 'Whitefield Supply Truck',
      type: 'Mini Truck',
      capacityUnits: 600,
      currentLocationName: 'Marathahalli',
      coordinates: BENGALURU_LOCATIONS.Marathahalli,
      homeWarehouse: whWF._id,
      isAvailable: false,
      assignmentStatus: 'IN_TRANSIT',
      driverName: 'Deepak Verma (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-05',
      name: 'Koramangala Relief Van',
      type: 'Delivery Van',
      capacityUnits: 260,
      currentLocationName: 'Koramangala',
      coordinates: BENGALURU_LOCATIONS.Koramangala,
      homeWarehouse: whKM._id,
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      driverName: 'Anil Kumar (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-06',
      name: 'Bommanahalli Swift Responder',
      type: 'Emergency Vehicle',
      capacityUnits: 150,
      currentLocationName: 'Bommanahalli',
      coordinates: BENGALURU_LOCATIONS.Bommanahalli,
      homeWarehouse: whBM._id,
      isAvailable: false,
      assignmentStatus: 'ASSIGNED',
      driverName: 'Prakash Hegde (Simulated)'
    },
    {
      vehicleId: 'RESQ-VH-07',
      name: 'Sarjapur Support Mini Truck',
      type: 'Mini Truck',
      capacityUnits: 500,
      currentLocationName: 'Koramangala',
      coordinates: BENGALURU_LOCATIONS.Koramangala,
      homeWarehouse: whKM._id,
      isAvailable: true,
      assignmentStatus: 'AVAILABLE',
      driverName: 'Manoj Shetty (Simulated)'
    }
  ]);

  const vhTransit = vehicles[3];
  const vhAssigned = vehicles[5];
  const vhDelivered = vehicles[4];

  // 5. Create 6 Emergencies (>= 5 required) across Bengaluru
  const emergencies = await Emergency.insertMany([
    {
      title: 'Electronic City Phase 1 Flash Flood & Stranded Residents',
      description:
        'Heavy monsoon waterlogging in Electronic City Phase 1 near Neeladri Nagar. 20 residents stranded on ground floors urgently require drinking water, food packets, and basic medical kits.',
      category: 'Flood',
      severity: 'HIGH',
      priority: 'HIGH',
      locationName: 'Electronic City',
      coordinates: { lat: 12.8421, lng: 77.6632 },
      affectedPeople: 20,
      requiredSupplies: [
        { item: 'Drinking Water', quantity: 60, unit: 'liters' },
        { item: 'Food Packets', quantity: 25, unit: 'packets' },
        { item: 'Medical Kits', quantity: 10, unit: 'kits' }
      ],
      contactInfo: '+91-98450-11223',
      status: 'PENDING',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Flood',
        computedSeverity: 'HIGH',
        computedPriority: 'HIGH',
        recommendedAction: 'Initiate rapid relief allocation and assign nearest available dispatch vehicle.',
        rationale: 'Evaluated Category "Flood"; 20 affected person(s); context signals (flood, waterlogging, stranded). Assigned HIGH priority.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date()
      },
      isSimulated: true
    },
    {
      title: 'Sarjapur Road Apartment Complex Water Contamination',
      description:
        'Overhead tank flooding caused drinking water shortage for 35 families in Sarjapur. Urgent clean drinking water and first aid kits requested.',
      category: 'Water Shortage',
      severity: 'HIGH',
      priority: 'HIGH',
      locationName: 'Sarjapur',
      coordinates: BENGALURU_LOCATIONS.Sarjapur,
      affectedPeople: 35,
      requiredSupplies: [
        { item: 'Drinking Water', quantity: 100, unit: 'liters' },
        { item: 'First Aid Kits', quantity: 12, unit: 'kits' }
      ],
      contactInfo: '+91-99001-22334',
      status: 'PENDING',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Water Shortage',
        computedSeverity: 'HIGH',
        computedPriority: 'HIGH',
        recommendedAction: 'Initiate rapid relief allocation and assign nearest available dispatch vehicle.',
        rationale: 'Evaluated Category "Water Shortage"; 35 affected person(s). Assigned HIGH priority.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date()
      },
      isSimulated: true
    },
    {
      title: 'Marathahalli Underpass Flooded - Medical & Shelter Relief',
      description:
        'Stormwater surge trapped commuters near Marathahalli junction. Elderly passengers require immediate medical kits, blankets, and water.',
      category: 'Flood',
      severity: 'CRITICAL',
      priority: 'CRITICAL',
      locationName: 'Marathahalli',
      coordinates: BENGALURU_LOCATIONS.Marathahalli,
      affectedPeople: 48,
      requiredSupplies: [
        { item: 'Drinking Water', quantity: 80, unit: 'liters' },
        { item: 'Medical Kits', quantity: 15, unit: 'kits' },
        { item: 'Blankets', quantity: 30, unit: 'units' }
      ],
      contactInfo: '+91-98802-55667',
      status: 'IN_TRANSIT',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Flood',
        computedSeverity: 'CRITICAL',
        computedPriority: 'CRITICAL',
        recommendedAction: 'Initiate immediate multi-warehouse emergency relief allocation and priority vehicle dispatch.',
        rationale: 'Flood with trapped elderly passengers near Marathahalli.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date(Date.now() - 25 * 60 * 1000)
      },
      isSimulated: true
    },
    {
      title: 'Bommanahalli Industrial Fire Smoke Exposure',
      description:
        'Minor warehouse electrical fire contained; nearby workers experiencing smoke inhalation need first aid kits and drinking water.',
      category: 'Fire',
      severity: 'CRITICAL',
      priority: 'CRITICAL',
      locationName: 'Bommanahalli',
      coordinates: { lat: 12.9055, lng: 77.6285 },
      affectedPeople: 18,
      requiredSupplies: [
        { item: 'First Aid Kits', quantity: 15, unit: 'kits' },
        { item: 'Drinking Water', quantity: 40, unit: 'liters' }
      ],
      contactInfo: '+91-97410-88990',
      status: 'DISPATCHED',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Fire',
        computedSeverity: 'CRITICAL',
        computedPriority: 'CRITICAL',
        recommendedAction: 'Immediate medical/first-aid dispatch via Bommanahalli Rapid Staging.',
        rationale: 'Fire category with smoke exposure.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date(Date.now() - 40 * 60 * 1000)
      },
      isSimulated: true
    },
    {
      title: 'Whitefield Construction Camp Food Shortage',
      description:
        'Road flooding cut off supply access for 40 workers in Whitefield Sector 2. Food packets and water needed.',
      category: 'Food Shortage',
      severity: 'MEDIUM',
      priority: 'MEDIUM',
      locationName: 'Whitefield',
      coordinates: { lat: 12.9742, lng: 77.7421 },
      affectedPeople: 40,
      requiredSupplies: [
        { item: 'Food Packets', quantity: 80, unit: 'packets' },
        { item: 'Drinking Water', quantity: 60, unit: 'liters' }
      ],
      contactInfo: '+91-96112-33445',
      status: 'DELIVERED',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Food Shortage',
        computedSeverity: 'MEDIUM',
        computedPriority: 'MEDIUM',
        recommendedAction: 'Allocate food and water from Whitefield Logistics Depot.',
        rationale: 'Isolated food shortage in Whitefield.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date(Date.now() - 120 * 60 * 1000)
      },
      isSimulated: true
    },
    {
      title: 'Koramangala 4th Block Clinic Power Outage & Medical Aid',
      description:
        'Local clinic backup exhausted during storm; requesting emergency medical kits and blankets for 12 patients.',
      category: 'Medical Emergency',
      severity: 'HIGH',
      priority: 'HIGH',
      locationName: 'Koramangala',
      coordinates: { lat: 12.9338, lng: 77.6289 },
      affectedPeople: 12,
      requiredSupplies: [
        { item: 'Medical Kits', quantity: 12, unit: 'kits' },
        { item: 'Blankets', quantity: 12, unit: 'units' }
      ],
      contactInfo: '+91-99860-44551',
      status: 'PENDING',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Medical Emergency',
        computedSeverity: 'HIGH',
        computedPriority: 'HIGH',
        recommendedAction: 'Dispatch medical kits and blankets from nearest stocked hub.',
        rationale: 'Medical emergency with clinic power outage.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date(Date.now() - 10 * 60 * 1000)
      },
      isSimulated: true
    },
    {
      title: 'HSR Layout Community Shelter Blanket Support',
      description:
        'Preventive overnight shelter setup in HSR Layout Sector 2 requesting 20 blankets for displaced commuters.',
      category: 'Other Disaster',
      severity: 'LOW',
      priority: 'LOW',
      locationName: 'HSR Layout',
      coordinates: BENGALURU_LOCATIONS['HSR Layout'],
      affectedPeople: 10,
      requiredSupplies: [{ item: 'Blankets', quantity: 20, unit: 'units' }],
      contactInfo: '+91-99860-77112',
      status: 'PENDING',
      reportedBy: citizen._id,
      locationSource: 'SEEDED',
      locationUpdatedAt: new Date(),
      aiAnalysis: {
        detectedCategory: 'Other Disaster',
        computedSeverity: 'LOW',
        computedPriority: 'LOW',
        recommendedAction: 'Queue standard supply allocation and monitor zone updates.',
        rationale: 'Evaluated Category "Other Disaster"; 10 affected person(s). Assigned LOW priority.',
        analysisSource: 'Deterministic Rule Engine',
        lastRunAt: new Date(Date.now() - 5 * 60 * 1000)
      },
      isSimulated: true
    }
  ]);

  const [, , emMarathahalli, emBommanahalli, emWhitefield] = emergencies;

  await Vehicle.findByIdAndUpdate(vhTransit._id, { assignedEmergency: emMarathahalli._id });
  await Vehicle.findByIdAndUpdate(vhAssigned._id, { assignedEmergency: emBommanahalli._id });

  // 6. Create Sample ReliefOrders for active/completed emergencies
  const orders = await ReliefOrder.insertMany([
    {
      orderNumber: 'ORD-801001',
      emergency: emMarathahalli._id,
      warehouse: whWF._id,
      vehicle: vhTransit._id,
      destinationName: 'Marathahalli',
      destinationCoordinates: emMarathahalli.coordinates,
      routeSummary: {
        routeName: 'Whitefield -> Sarjapur - Marathahalli Link -> Marathahalli',
        corridors: ['Whitefield Main Corridor', 'Sarjapur - Marathahalli Link'],
        waypoints: [
          { ...whWF.coordinates, label: whWF.name },
          { lat: 12.964, lng: 77.721, label: 'Kundalahalli Simulated Waypoint' },
          { ...emMarathahalli.coordinates, label: 'Marathahalli' }
        ],
        roadCondition: 'MODERATE',
        distanceKm: 6.8,
        estimatedMinutes: 18,
        routeScore: 81.2,
        safetyDisclaimer: 'Simulated road condition assessment. Does not guarantee live road safety.'
      },
      allocatedSupplies: emMarathahalli.requiredSupplies,
      estimatedDeliveryTime: new Date(Date.now() + 14 * 60 * 1000),
      estimatedMinutes: 18,
      status: 'IN_TRANSIT',
      stockConfirmedByWarehouse: true,
      timeline: [
        { status: 'PENDING', timestamp: new Date(Date.now() - 30 * 60 * 1000), note: 'Emergency reported' },
        { status: 'ALLOCATED', timestamp: new Date(Date.now() - 24 * 60 * 1000), note: 'AI Swarm allocated Whitefield Depot & RESQ-VH-04' },
        { status: 'DISPATCHED', timestamp: new Date(Date.now() - 18 * 60 * 1000), note: 'Stock verified & loaded at Whitefield Depot' },
        { status: 'IN_TRANSIT', timestamp: new Date(Date.now() - 10 * 60 * 1000), note: 'En route via Kundalahalli corridor (simulated)' }
      ],
      isSimulated: true
    },
    {
      orderNumber: 'ORD-801002',
      emergency: emBommanahalli._id,
      warehouse: whEC._id,
      vehicle: vhAssigned._id,
      destinationName: 'Bommanahalli',
      destinationCoordinates: emBommanahalli.coordinates,
      routeSummary: {
        routeName: 'Electronic City -> NICE / Bypass Corridor -> Bommanahalli',
        corridors: ['Bannerghatta - Electronic City Link'],
        waypoints: [
          { ...whEC.coordinates, label: whEC.name },
          { lat: 12.875, lng: 77.642, label: 'Kudlu Gate Simulated Waypoint' },
          { ...emBommanahalli.coordinates, label: 'Bommanahalli' }
        ],
        roadCondition: 'CLEAR',
        distanceKm: 8.4,
        estimatedMinutes: 16,
        routeScore: 91.5,
        safetyDisclaimer: 'Simulated road condition assessment. Does not guarantee live road safety.'
      },
      allocatedSupplies: emBommanahalli.requiredSupplies,
      estimatedDeliveryTime: new Date(Date.now() + 16 * 60 * 1000),
      estimatedMinutes: 16,
      status: 'DISPATCHED',
      stockConfirmedByWarehouse: true,
      timeline: [
        { status: 'PENDING', timestamp: new Date(Date.now() - 45 * 60 * 1000), note: 'Emergency reported' },
        { status: 'ALLOCATED', timestamp: new Date(Date.now() - 38 * 60 * 1000), note: 'AI Swarm allocated Electronic City Hub & RESQ-VH-06' },
        { status: 'DISPATCHED', timestamp: new Date(Date.now() - 20 * 60 * 1000), note: 'Dispatched from Electronic City Hub' }
      ],
      isSimulated: true
    },
    {
      orderNumber: 'ORD-801003',
      emergency: emWhitefield._id,
      warehouse: whWF._id,
      vehicle: vhDelivered._id,
      destinationName: 'Whitefield',
      destinationCoordinates: emWhitefield.coordinates,
      routeSummary: {
        routeName: 'Whitefield -> Whitefield Main Corridor -> Whitefield',
        corridors: ['Whitefield Main Corridor'],
        waypoints: [
          { ...whWF.coordinates, label: whWF.name },
          { ...emWhitefield.coordinates, label: 'Whitefield Sector 2' }
        ],
        roadCondition: 'CLEAR',
        distanceKm: 3.2,
        estimatedMinutes: 9,
        routeScore: 95.8,
        safetyDisclaimer: 'Simulated road condition assessment. Does not guarantee live road safety.'
      },
      allocatedSupplies: emWhitefield.requiredSupplies,
      estimatedDeliveryTime: new Date(Date.now() - 95 * 60 * 1000),
      estimatedMinutes: 9,
      status: 'DELIVERED',
      stockConfirmedByWarehouse: true,
      timeline: [
        { status: 'PENDING', timestamp: new Date(Date.now() - 125 * 60 * 1000), note: 'Emergency reported' },
        { status: 'ALLOCATED', timestamp: new Date(Date.now() - 118 * 60 * 1000), note: 'Allocated Whitefield Depot' },
        { status: 'DISPATCHED', timestamp: new Date(Date.now() - 110 * 60 * 1000), note: 'Dispatched' },
        { status: 'IN_TRANSIT', timestamp: new Date(Date.now() - 105 * 60 * 1000), note: 'In transit' },
        { status: 'DELIVERED', timestamp: new Date(Date.now() - 96 * 60 * 1000), note: 'Delivered and signed at Whitefield camp' }
      ],
      isSimulated: true
    }
  ]);

  // 7. Seed sample AgentExecution logs for the Marathahalli workflow
  const wfRun = 'WF-SEED-801001';
  await AgentExecution.insertMany([
    {
      workflowRunId: wfRun,
      emergency: emMarathahalli._id,
      reliefOrder: orders[0]._id,
      agentName: 'Emergency Detection Agent',
      stepOrder: 1,
      executionTimeMs: 4,
      inputSummary: 'Flood at Marathahalli (48 affected, reported CRITICAL)',
      decision: 'Classified as CRITICAL severity / CRITICAL priority',
      output: { severity: 'CRITICAL', priority: 'CRITICAL' },
      status: 'SUCCESS'
    },
    {
      workflowRunId: wfRun,
      emergency: emMarathahalli._id,
      reliefOrder: orders[0]._id,
      agentName: 'Supply Management Agent',
      stepOrder: 2,
      executionTimeMs: 11,
      inputSummary: 'Checked 4 warehouses for 80 Drinking Water, 15 Medical Kits, 30 Blankets',
      decision: 'Selected Whitefield Logistics Depot (5.92 km away, score 119.34)',
      output: { selectedWarehouse: whWF.name },
      status: 'SUCCESS'
    },
    {
      workflowRunId: wfRun,
      emergency: emMarathahalli._id,
      reliefOrder: orders[0]._id,
      agentName: 'Route Intelligence Agent',
      stepOrder: 3,
      executionTimeMs: 3,
      inputSummary: 'Evaluated 3 simulated routes (Whitefield -> Marathahalli, priority CRITICAL)',
      decision: 'Selected "Whitefield -> Sarjapur - Marathahalli Link -> Marathahalli" (MODERATE, 6.8 km, ETA 18 min)',
      output: { roadCondition: 'MODERATE', distanceKm: 6.8, estimatedMinutes: 18 },
      status: 'WARNING'
    },
    {
      workflowRunId: wfRun,
      emergency: emMarathahalli._id,
      reliefOrder: orders[0]._id,
      agentName: 'Dispatch Agent',
      stepOrder: 4,
      executionTimeMs: 7,
      inputSummary: 'Evaluated available vehicles for 125 supply units',
      decision: 'Assigned RESQ-VH-04 (Mini Truck, cap 600)',
      output: { vehicleId: 'RESQ-VH-04', type: 'Mini Truck' },
      status: 'SUCCESS'
    },
    {
      workflowRunId: wfRun,
      emergency: emMarathahalli._id,
      reliefOrder: orders[0]._id,
      agentName: 'Coordination Agent',
      stepOrder: 5,
      executionTimeMs: 31,
      inputSummary: 'Orchestrated 4 agents for "Marathahalli Underpass Flooded - Medical & Shelter Relief"',
      decision: 'Relief order ORD-801001 allocated via Whitefield Logistics Depot & RESQ-VH-04',
      output: { orderNumber: 'ORD-801001', workflowStatus: 'IN_TRANSIT' },
      status: 'SUCCESS'
    }
  ]);

  // 8. Notifications
  await Notification.insertMany([
    {
      recipient: citizen._id,
      targetRole: 'CITIZEN',
      emergency: emMarathahalli._id,
      title: 'Delivery Update (ORD-801001): IN_TRANSIT',
      message: 'Relief vehicle RESQ-VH-04 is en route to Marathahalli (ETA ~14 min, simulated).',
      type: 'INFO'
    },
    {
      targetRole: 'ADMIN',
      emergency: emergencies[0]._id,
      title: 'Awaiting AI Coordination: Electronic City Flood',
      message: '20 residents require Drinking Water, Food Packets & Medical Kits. Click "INITIATE AI RESPONSE" to dispatch.',
      type: 'WARNING'
    },
    {
      targetRole: 'WAREHOUSE_MANAGER',
      emergency: emBommanahalli._id,
      title: 'Dispatch Active: ORD-801002',
      message: 'RESQ-VH-06 dispatched from Electronic City Relief Hub to Bommanahalli.',
      type: 'SUCCESS'
    }
  ]);

  console.log('[Seed] RESQNET AI Bengaluru simulation dataset seeded successfully.');
}

export async function seedDatabaseIfEmpty() {
  const [userCount, warehouseCount] = await Promise.all([
    User.countDocuments(),
    Warehouse.countDocuments()
  ]);
  if (userCount === 0 && warehouseCount === 0) {
    await seedDatabase({ clearExisting: false });
  }
}

// Allow direct CLI execution: `node scripts/seed.js`
const isDirectExecution = process.argv[1] && process.argv[1].endsWith('seed.js');
if (isDirectExecution) {
  connectDB()
    .then(() => seedDatabase({ clearExisting: true }))
    .then(() => disconnectDB())
    .then(() => {
      console.log('[Seed] Done.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}
